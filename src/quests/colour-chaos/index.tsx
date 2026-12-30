import React, { useEffect, useState } from 'react';
import { Award, Check, Crown, RefreshCw, Zap } from 'lucide-react';
import {
  CHAOS_TOKENS,
  generateUniqueTeamTargetGrid,
} from '../../data/chaosContent';
import { getActiveEventWords } from '../../data/wordFolders';
import { computeCompetitionRanks } from '../../engine/scoring';
import type { QuestContextProps, QuestModule, RoomState } from '../../engine/types';
import { ProgressBar, formatElapsed } from '../../components/SharedUI';
import { sound } from '../../engine/sound';

const GRID_SIZE = 4; // 4x4 grid (16 cells)

interface TeamChaosProgress {
  captainId: string | null;
  builderIds: string[]; // exactly x - 1 builders (indices 0..x-2 => colours)
  targetGrid: Record<string, number>; // cellKey "r-c" -> colourIndex (0..builderIds.length-1)
  grid: Record<string, number>; // current filled cells "r-c" -> colourIndex
  finishedAt: number | null;
  themeWord?: string;
}

interface ChaosState {
  startedAt: number;
  playerRoleMap: Record<string, number>; // builder playerId -> colourIndex (0..x-2)
  teamProgress: Record<string, TeamChaosProgress>;
}

function getToken(colorIdx: number) {
  return CHAOS_TOKENS[colorIdx % CHAOS_TOKENS.length];
}

function countGridMatch(
  target: Record<string, number>,
  actual: Record<string, number>
): { matched: number; total: number; wrong: number; exact: boolean } {
  const targetKeys = Object.keys(target);
  const actualKeys = Object.keys(actual);
  let matched = 0;
  let wrong = 0;
  for (const k of targetKeys) {
    if (actual[k] === target[k]) matched++;
  }
  for (const k of actualKeys) {
    if (actual[k] !== target[k]) wrong++;
  }
  const exact = matched === targetKeys.length && wrong === 0 && targetKeys.length > 0;
  return { matched, total: targetKeys.length, wrong, exact };
}

function buildTeamProgress(
  teamMembers: RoomState['players'],
  existingSignatures: Set<string>,
  captainOverrideId?: string,
  themeWord?: string
): { progress: TeamChaosProgress; roleMap: Record<string, number> } {
  const captain =
    (captainOverrideId ? teamMembers.find((m) => m.id === captainOverrideId) : null) ??
    (teamMembers.length > 0
      ? teamMembers[Math.floor(Math.random() * teamMembers.length)]
      : null);

  const builders = captain ? teamMembers.filter((m) => m.id !== captain.id) : teamMembers;
  const roleMap: Record<string, number> = {};
  builders.forEach((b, idx) => {
    roleMap[b.id] = idx;
  });

  const colorCount = Math.max(1, builders.length); // strictly (x - 1) colours!
  const targetGrid = generateUniqueTeamTargetGrid(colorCount, existingSignatures, GRID_SIZE);

  return {
    progress: {
      captainId: captain?.id ?? null,
      builderIds: builders.map((b) => b.id),
      targetGrid,
      grid: {},
      finishedAt: null,
      themeWord,
    },
    roleMap,
  };
}

/**
 * Strict speed scoring:
 * - Only teams that EXACTLY complete the target pattern earn points.
 * - Fastest finisher gets maxRankXp (default 100), slowest finisher gets 0 XP.
 * - Linearly scaled between fastest and slowest finishers.
 * - Any team that did NOT finish before the host stops gets 0 XP.
 */
export function computeChaosResults(state: ChaosState, room: QuestContextProps['room']) {
  const maxXp = room.scoringSettings?.maxRankXp ?? 100;
  const finishedTeams = room.teams
    .filter((t) => Boolean(state.teamProgress[t.id]?.finishedAt))
    .sort((a, b) => (state.teamProgress[a.id]!.finishedAt! - state.teamProgress[b.id]!.finishedAt!));

  const explicitXpByTeam: Record<string, number> = {};
  if (finishedTeams.length === 1) {
    explicitXpByTeam[finishedTeams[0].id] = maxXp;
  } else if (finishedTeams.length >= 2) {
    finishedTeams.forEach((t, idx) => {
      const ratio = 1 - idx / (finishedTeams.length - 1);
      explicitXpByTeam[t.id] = Math.round(maxXp * ratio);
    });
  }

  return computeCompetitionRanks(
    room.teams.map((team) => {
      const prog = state.teamProgress[team.id];
      const stats = prog
        ? countGridMatch(prog.targetGrid ?? {}, prog.grid ?? {})
        : { matched: 0, total: 0, wrong: 0, exact: false };
      const finished = prog?.finishedAt ?? null;
      const elapsed = finished ? Math.max(0, finished - state.startedAt) : null;
      const xp = finished ? (explicitXpByTeam[team.id] ?? 0) : 0;

      return {
        teamId: team.id,
        rawScore: finished ? 10000 : stats.matched * 10 - stats.wrong,
        rawLabel: finished ? `Done in ${formatElapsed(elapsed)}` : `Incomplete (${stats.matched}/${stats.total})`,
        tieBreakerMs: elapsed,
        explicitXp: xp,
        breakdown: {
          Status: finished ? 'Completed' : 'Incomplete',
          Cells: `${stats.matched}/${stats.total}`,
          Time: finished ? formatElapsed(elapsed) : '—',
          Points: `${xp} XP`,
        },
      };
    })
  );
}

const GridPreview: React.FC<{
  grid: Record<string, number>;
  compact?: boolean;
}> = ({ grid, compact }) => (
  <div
    className={`grid grid-cols-4 gap-1.5 ${
      compact ? 'p-2 rounded-xl border-2' : 'p-2.5 rounded-2xl border-3 shadow-[5px_5px_0px_#282339]'
    } border-[#282339] bg-white`}
  >
    {Array.from({ length: GRID_SIZE * GRID_SIZE }, (_, idx) => {
      const row = Math.floor(idx / GRID_SIZE);
      const col = idx % GRID_SIZE;
      const key = `${row}-${col}`;
      const cIdx = grid[key];
      const filled = typeof cIdx === 'number';
      const tok = filled ? getToken(cIdx) : null;
      return (
        <div
          key={key}
          className={`aspect-square rounded-lg border-2 border-[#282339] flex flex-col items-center justify-center ${
            filled ? '' : 'bg-[#FAF9FC]'
          }`}
          style={tok ? { backgroundColor: tok.bg } : undefined}
        >
          {tok ? (
            <>
              <span className={`${compact ? 'text-sm' : 'text-xl'} leading-none font-bold`}>{tok.symbol}</span>
              {!compact && <span className="font-mono text-[10px] font-extrabold leading-tight">{tok.letter}</span>}
            </>
          ) : null}
        </div>
      );
    })}
  </div>
);

const ChaosHostView: React.FC<QuestContextProps> = ({
  room,
  questState,
  updateQuestData,
  completeQuest,
}) => {
  const state = questState.data as unknown as ChaosState;
  const [tick, setTick] = useState(Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setTick(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  const rotateCaptain = (teamId: string) => {
    updateQuestData((prev) => {
      const s = prev as unknown as ChaosState;
      const curr = s.teamProgress[teamId];
      const members = room.players.filter((p) => p.teamId === teamId);
      if (!curr || members.length < 2) return prev;
      const currIdx = members.findIndex((m) => m.id === curr.captainId);
      const nextCaptain = members[(currIdx + 1) % members.length];
      const existingSigs = new Set<string>();
      for (const [tid, tp] of Object.entries(s.teamProgress)) {
        if (tid !== teamId && tp?.targetGrid) {
          existingSigs.add(
            Object.keys(tp.targetGrid)
              .sort()
              .map((k) => `${k}:${tp.targetGrid[k]}`)
              .join('|')
          );
        }
      }
      const { progress, roleMap } = buildTeamProgress(members, existingSigs, nextCaptain.id, curr.themeWord);
      const nextRoleMap = { ...s.playerRoleMap };
      members.forEach((m) => delete nextRoleMap[m.id]);
      Object.assign(nextRoleMap, roleMap);
      return {
        ...s,
        playerRoleMap: nextRoleMap,
        teamProgress: { ...s.teamProgress, [teamId]: progress },
      };
    });
    sound.tap();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl border-2 border-[#282339] bg-[#DCEAF9]">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#282339]/70">
            Captain + Builders · 4×4 Pattern Race
          </p>
          <p className="text-lg font-display font-bold">
            Only each team’s Captain sees their unique target grid (x − 1 colours)
          </p>
        </div>
        <button
          type="button"
          onClick={() => completeQuest(computeChaosResults(state, room))}
          className="sq-btn bg-[#7655B5] text-white px-4 py-2 text-sm"
        >
          <Award className="w-4 h-4" />
          Stop & Award Speed Points
        </button>
      </div>

      <div className="p-3 rounded-xl border-2 border-[#282339]/25 bg-[#FAF0B8]/45 text-xs font-medium text-[#282339]/85">
        <strong>Scoring rule:</strong> Fastest finished team gets highest points ({room.scoringSettings?.maxRankXp ?? 100} XP). Slowest finisher gets <strong>0 XP</strong>. Any team that hasn’t finished when you stop gets <strong>0 XP</strong>.
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {room.teams.map((team) => {
          const prog = state.teamProgress[team.id];
          const members = room.players.filter((p) => p.teamId === team.id);
          const captain = members.find((m) => m.id === prog?.captainId);
          const stats = prog
            ? countGridMatch(prog.targetGrid ?? {}, prog.grid ?? {})
            : { matched: 0, total: 0, wrong: 0, exact: false };
          const pct = stats.total > 0 ? Math.round((stats.matched / stats.total) * 100) : 0;

          return (
            <div key={team.id} className="sq-card-sm p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-7 h-7 rounded-lg border-2 border-[#282339] flex items-center justify-center font-bold text-xs shrink-0"
                    style={{ backgroundColor: team.color }}
                  >
                    {team.symbol}
                  </span>
                  <span className="font-display font-bold truncate">{team.name}</span>
                </div>
                <span className={`font-mono text-xs font-bold tabular-nums px-2 py-0.5 rounded border border-[#282339] ${prog?.finishedAt ? 'bg-[#D9ED9D]' : 'bg-[#F3F1F7]'}`}>
                  {prog?.finishedAt ? 'DONE' : `${stats.matched}/${stats.total}`}
                </span>
              </div>

              <div className="flex items-center justify-between text-xs gap-2">
                <span className="inline-flex items-center gap-1 font-bold text-[#7655B5] truncate">
                  <Crown className="w-3.5 h-3.5 shrink-0" />
                  Captain: {captain?.name ?? 'None'}
                </span>
                <span className="font-mono text-[#282339]/70 shrink-0">
                  {Math.max(1, members.length - 1)} colours
                </span>
              </div>

              <ProgressBar value={pct} color="#7655B5" />

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-mono text-[#282339]/75">
                  {prog?.finishedAt
                    ? formatElapsed(prog.finishedAt - state.startedAt)
                    : formatElapsed(tick - state.startedAt)}
                  {!prog?.finishedAt && stats.wrong > 0 ? ` · ${stats.wrong} wrong` : ''}
                </span>
                {!prog?.finishedAt && members.length >= 2 && (
                  <button
                    type="button"
                    onClick={() => rotateCaptain(team.id)}
                    className="sq-btn bg-white px-2.5 py-1 text-[11px]"
                  >
                    <RefreshCw className="w-3 h-3" /> Change Captain
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const ChaosPlayerView: React.FC<QuestContextProps> = ({
  room,
  questState,
  currentPlayer,
  updateQuestData,
}) => {
  const state = questState.data as unknown as ChaosState;

  if (!currentPlayer?.teamId) {
    return <p className="text-center p-6 text-sm">Waiting for team assignment…</p>;
  }

  const teamId = currentPlayer.teamId;
  const prog = state.teamProgress[teamId];
  if (!prog) {
    return <p className="text-center p-6 text-sm">Setting up your team’s grid…</p>;
  }

  const teamMembers = room.players.filter((p) => p.teamId === teamId);
  const isCaptain = prog.captainId === currentPlayer.id;
  const roleIdx = state.playerRoleMap[currentPlayer.id] ?? 0;
  const token = getToken(roleIdx);
  const liveStats = countGridMatch(prog.targetGrid ?? {}, prog.grid ?? {});

  if (prog.finishedAt) {
    return (
      <div className="sq-card p-6 bg-[#D9ED9D] text-center space-y-2">
        <Zap className="w-12 h-12 mx-auto" />
        <h3 className="font-display font-extrabold text-3xl">Pattern Complete!</h3>
        <p className="font-mono font-bold text-xl tabular-nums">
          {formatElapsed(prog.finishedAt - state.startedAt)}
        </p>
        <p className="text-sm text-[#282339]/80">Watch the big screen as other teams finish!</p>
      </div>
    );
  }

  // CAPTAIN VIEW: sees the secret target 4x4 grid and instructs builders verbally
  if (isCaptain) {
    return (
      <div className="space-y-4">
        <div className="p-4 rounded-2xl border-2 border-[#282339] bg-[#FAF0B8] space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#7655B5]">
            <Crown className="w-4 h-4" /> You Are the Captain
          </div>
          <h3 className="font-display font-extrabold text-xl">
            Direct your team to match this pattern!
          </h3>
          <p className="text-xs text-[#282339]/80">
            Only you can see this grid. Call out row/column coordinates (1–4) and colours. You cannot tap cells yourself.
          </p>
          {prog.themeWord && (
            <p className="text-xs font-bold text-[#7655B5] pt-0.5">Codeword: {prog.themeWord}</p>
          )}
        </div>

        {/* Target Pattern */}
        <div className="space-y-1.5">
          <p className="text-xs font-bold uppercase tracking-wider text-[#282339]/65 px-1">
            Target Pattern (Keep Secret!)
          </p>
          <GridPreview grid={prog.targetGrid ?? {}} />
        </div>

        {/* Colour → Teammate Legend */}
        <div className="sq-card-flat p-3 space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#282339]/65">
            Your Builders ({prog.builderIds.length} colours)
          </p>
          <div className="flex flex-wrap gap-1.5">
            {prog.builderIds.map((bid, idx) => {
              const member = teamMembers.find((m) => m.id === bid);
              const tok = getToken(idx);
              return (
                <span
                  key={bid}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border-2 border-[#282339] text-xs font-bold"
                  style={{ backgroundColor: tok.bg }}
                >
                  {tok.symbol} {tok.label}: {member?.name ?? `Builder ${idx + 1}`}
                </span>
              );
            })}
          </div>
        </div>

        {/* Live Team Progress Preview */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold px-1">
            <span className="text-[#282339]/65 uppercase tracking-wider">Team’s Live Grid</span>
            <span className="font-mono text-[#7655B5]">
              {liveStats.matched}/{liveStats.total} correct
              {liveStats.wrong > 0 ? ` · ${liveStats.wrong} wrong` : ''}
            </span>
          </div>
          <GridPreview grid={prog.grid ?? {}} compact />
        </div>
      </div>
    );
  }

  // BUILDER VIEW: empty 4x4 grid, only paints own colour, NEVER sees target pattern
  const handleCellTap = (cellKey: string) => {
    if (prog.finishedAt) return;
    const now = Date.now();
    sound.tap();

    updateQuestData((prev) => {
      const s = prev as unknown as ChaosState;
      const curr = s.teamProgress[teamId];
      if (!curr || curr.finishedAt) return prev;
      // Captain cannot paint cells
      if (curr.captainId === currentPlayer.id) return prev;

      const nextGrid: Record<string, number> = { ...(curr.grid ?? {}) };
      if (nextGrid[cellKey] === roleIdx) {
        delete nextGrid[cellKey];
      } else {
        nextGrid[cellKey] = roleIdx;
      }

      const check = countGridMatch(curr.targetGrid ?? {}, nextGrid);
      if (check.exact) sound.success();

      return {
        ...s,
        teamProgress: {
          ...s.teamProgress,
          [teamId]: {
            ...curr,
            grid: nextGrid,
            finishedAt: check.exact ? now : null,
          },
        },
      };
    });
  };

  const clearMyCells = () => {
    updateQuestData((prev) => {
      const s = prev as unknown as ChaosState;
      const curr = s.teamProgress[teamId];
      if (!curr || curr.finishedAt) return prev;
      const nextGrid: Record<string, number> = {};
      for (const [k, v] of Object.entries(curr.grid ?? {})) {
        if (v !== roleIdx) nextGrid[k] = v;
      }
      return {
        ...s,
        teamProgress: {
          ...s.teamProgress,
          [teamId]: { ...curr, grid: nextGrid },
        },
      };
    });
    sound.tap();
  };

  const captainName = teamMembers.find((m) => m.id === prog.captainId)?.name ?? 'your Captain';

  return (
    <div className="space-y-4">
      <div
        className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border-2 border-[#282339]"
        style={{ backgroundColor: token.bg }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xl leading-none font-bold">{token.symbol}</span>
          <span className="font-display font-extrabold text-sm truncate">
            Your Colour: {token.label} · {token.letter}
          </span>
        </div>
        <button
          type="button"
          onClick={clearMyCells}
          className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-white border-2 border-[#282339] shrink-0 cursor-pointer hover:bg-[#FAF0B8]"
        >
          Clear Mine
        </button>
      </div>

      {/* Interactive 4x4 Team Grid with Row/Col hints */}
      <div className="grid grid-cols-4 gap-2 p-2.5 rounded-2xl border-3 border-[#282339] bg-white shadow-[5px_5px_0px_#282339]">
        {Array.from({ length: GRID_SIZE * GRID_SIZE }, (_, idx) => {
          const row = Math.floor(idx / GRID_SIZE);
          const col = idx % GRID_SIZE;
          const key = `${row}-${col}`;
          const cIdx = (prog.grid ?? {})[key];
          const filled = typeof cIdx === 'number';
          const tok = filled ? getToken(cIdx) : null;
          const isMine = cIdx === roleIdx;
          return (
            <button
              key={key}
              type="button"
              onClick={() => handleCellTap(key)}
              aria-label={tok ? `${tok.label} row ${row + 1} col ${col + 1}` : `Empty row ${row + 1} col ${col + 1}`}
              className={`aspect-square rounded-xl border-2 border-[#282339] flex flex-col items-center justify-center transition-transform active:scale-95 cursor-pointer select-none relative ${
                filled ? (isMine ? 'shadow-[inset_0_0_0_2px_#282339]' : '') : 'bg-[#FAF9FC] hover:bg-[#F3F1F7]'
              }`}
              style={tok ? { backgroundColor: tok.bg } : undefined}
            >
              {tok ? (
                <>
                  <span className="text-xl leading-none font-bold">{tok.symbol}</span>
                  <span className="font-mono text-[10px] font-extrabold leading-tight">{tok.letter}</span>
                </>
              ) : (
                <span className="font-mono text-[10px] font-bold text-[#282339]/30">
                  {row + 1},{col + 1}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <p className="text-center text-xs font-bold text-[#282339]/80">
        Listen to <strong>{captainName}</strong> (Captain) and tap cells to fill your colour!
      </p>
      <p className="text-center text-[11px] font-medium text-[#282339]/60">
        Coordinates are Row, Column (1–4). Tap your own cell again to undo.
      </p>
    </div>
  );
};

const ChaosDisplayView: React.FC<QuestContextProps> = ({ room, questState }) => {
  const state = questState.data as unknown as ChaosState;
  const [tick, setTick] = useState(Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setTick(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  const rows = room.teams
    .map((team) => {
      const members = room.players.filter((p) => p.teamId === team.id);
      const prog = state.teamProgress[team.id];
      const captain = members.find((m) => m.id === prog?.captainId);
      const stats = prog
        ? countGridMatch(prog.targetGrid ?? {}, prog.grid ?? {})
        : { matched: 0, total: 0, wrong: 0, exact: false };
      const pct = stats.total > 0 ? Math.round((stats.matched / stats.total) * 100) : 0;
      return { team, captain, prog, stats, pct };
    })
    .sort((a, b) => {
      if (a.prog?.finishedAt && b.prog?.finishedAt) return a.prog.finishedAt - b.prog.finishedAt;
      if (a.prog?.finishedAt) return -1;
      if (b.prog?.finishedAt) return 1;
      return b.pct - a.pct;
    });

  return (
    <div className="space-y-5">
      <div className="text-center space-y-1">
        <p className="text-base font-bold text-[#7655B5] uppercase tracking-wider">
          Captain Commands · Builders Paint
        </p>
        <h2 className="text-3xl sm:text-5xl font-display font-extrabold">
          Match your team’s secret 4×4 colour grid!
        </h2>
      </div>

      <div className="grid gap-4 max-w-5xl mx-auto">
        {rows.map(({ team, captain, prog, stats, pct }, idx) => (
          <div key={team.id} className="sq-card p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="font-mono font-bold text-2xl text-[#282339]/55 w-9 tabular-nums">
                  #{idx + 1}
                </span>
                <span
                  className="w-11 h-11 rounded-xl border-2 border-[#282339] flex items-center justify-center font-bold text-lg shrink-0"
                  style={{ backgroundColor: team.color }}
                >
                  {team.symbol}
                </span>
                <div>
                  <div className="font-display font-extrabold text-2xl leading-tight">{team.name}</div>
                  <div className="text-xs font-bold text-[#7655B5] flex items-center gap-1">
                    <Crown className="w-3.5 h-3.5" /> Captain: {captain?.name ?? '—'}
                    {prog?.finishedAt && (
                      <span className="ml-2 inline-flex items-center gap-1 text-[#282339]">
                        <Check className="w-3.5 h-3.5" /> Finished!
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="font-mono font-bold text-xl tabular-nums">
                {prog?.finishedAt
                  ? formatElapsed(prog.finishedAt - state.startedAt)
                  : `${stats.matched}/${stats.total} · ${formatElapsed(tick - state.startedAt)}`}
              </div>
            </div>

            <ProgressBar value={prog?.finishedAt ? 100 : pct} color="#7655B5" height="h-4" />
          </div>
        ))}
      </div>
    </div>
  );
};

export const colourChaosModule: QuestModule = {
  id: 'colour-chaos',
  name: 'Colour Chaos',
  shortTagline: 'One captain. Different grids. Race the clock.',
  description: 'One Captain per team sees a unique secret 4×4 target grid and guides the remaining x−1 teammates (each holding one colour) to recreate it fastest.',
  instructions: [
    'At the start, one player per team is chosen as Captain — only they see the secret target pattern.',
    'The other x−1 teammates each hold a unique colour on an empty 4×4 grid.',
    'Each team gets a different target pattern! Call out coordinates (Row, Col) and colours clearly.',
    'Fastest completion earns the highest points. The slowest team and unfinished teams get 0 points.',
  ],
  categories: ['Teamwork', 'Communication', 'Leadership'],
  skillsUnlocked: 'Clear leadership and concise instructions turn separate hands into one coordinated team.',
  estimatedDurationMin: 6,
  minParticipants: 3,
  maxParticipants: 120,
  teamSizeRequirement: 'Minimum 3 players per team (1 Captain + x−1 Builders holding unique colours).',
  visualIdentity: {
    pastelBg: '#DCEAF9',
    accentColor: '#7655B5',
    borderColor: '#282339',
    iconName: 'Palette',
    badgeLabel: 'Quest 02',
  },
  defaultEnabled: true,
  defaultRounds: 1,
  defaultConfig: {
    timeLimits: { quest: 180 },
  },
  defaultScoringWeights: { completionTime: 1 },
  phases: [{ id: 'play', label: 'Pattern Race' }],
  createInitialState: (room) => {
    const playerRoleMap: Record<string, number> = {};
    const teamProgress: Record<string, TeamChaosProgress> = {};
    const existingSigs = new Set<string>();
    const customWords = getActiveEventWords(room);

    room.teams.forEach((team, idx) => {
      const members = room.players.filter((p) => p.teamId === team.id);
      const word = customWords.length > 0 ? customWords[idx % customWords.length] : undefined;
      const built = buildTeamProgress(members, existingSigs, undefined, word);
      teamProgress[team.id] = built.progress;
      Object.assign(playerRoleMap, built.roleMap);
    });

    return {
      startedAt: Date.now(),
      playerRoleMap,
      teamProgress,
    };
  },
  HostView: ChaosHostView,
  PlayerView: ChaosPlayerView,
  DisplayView: ChaosDisplayView,
};
