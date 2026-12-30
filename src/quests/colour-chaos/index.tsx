import React, { useEffect, useState } from 'react';
import { Award, Play, RotateCcw, Zap } from 'lucide-react';
import { CHAOS_TOKENS, DEFAULT_CHAOS_TASKS, type ChaosTaskTemplate } from '../../data/chaosContent';
import { computeCompetitionRanks } from '../../engine/scoring';
import type { QuestContextProps, QuestModule } from '../../engine/types';
import { ProgressBar, formatElapsed } from '../../components/SharedUI';
import { sound } from '../../engine/sound';

interface GridCellFill {
  playerId: string;
  roleIndex: number;
  bg: string;
  symbol: string;
  letter: string;
  label: string;
}

const GRID_SIZE = 4; // 4x4 empty grid (16 cells)

interface TeamChaosProgress {
  taskIndex: number;
  taps: Array<{ playerId: string; roleIndex: number; at: number }>;
  grid?: Record<string, GridCellFill>;
  taskStartedAt: number;
  finishedAt: number | null;
  resets: number;
  lastError: string | null;
}

interface ChaosState {
  tasks: ChaosTaskTemplate[];
  startedAt: number;
  playerRoleMap: Record<string, number>; // playerId -> roleIndex (0..teamSize-1)
  teamProgress: Record<string, TeamChaosProgress>;
  windowMs: number;
}

function resolveSequence(task: ChaosTaskTemplate, teamSize: number): number[] {
  const safeSize = Math.max(1, teamSize);
  const mapped = task.roleIndices.map((r) => r % safeSize);
  if (task.type === 'reverse') return [...mapped].reverse();
  return mapped;
}

function computeChaosResults(state: ChaosState, room: QuestContextProps['room']) {
  const total = state.tasks.length || 1;
  return computeCompetitionRanks(
    room.teams.map((team) => {
      const prog = state.teamProgress[team.id];
      const completed = prog ? Math.min(prog.taskIndex, total) : 0;
      const pct = Math.round((completed / total) * 100);
      const finished = prog?.finishedAt ?? null;
      const elapsed = finished ? Math.max(0, finished - state.startedAt) : null;
      // Teams completing all tasks always outrank incomplete teams, then sorted by elapsed time
      return {
        teamId: team.id,
        rawScore: completed * 100 + pct,
        rawLabel: finished ? `Done in ${formatElapsed(elapsed)}` : `${completed}/${total} tasks`,
        tieBreakerMs: elapsed,
        breakdown: {
          Tasks: `${completed}/${total}`,
          Progress: `${pct}%`,
          Time: formatElapsed(elapsed),
          Resets: prog?.resets ?? 0,
        },
      };
    })
  );
}

const ChaosHostView: React.FC<QuestContextProps> = ({
  room,
  questState,
  updateQuestData,
  completeQuest,
}) => {
  const state = questState.data as unknown as ChaosState;
  const total = state.tasks.length;

  const simulateTeamStep = (teamId: string) => {
    const now = Date.now();
    updateQuestData((prev) => {
      const s = prev as unknown as ChaosState;
      const curr = s.teamProgress[teamId];
      if (!curr || curr.finishedAt) return prev;
      const nextIdx = curr.taskIndex + 1;
      const isDone = nextIdx >= s.tasks.length;
      return {
        ...s,
        teamProgress: {
          ...s.teamProgress,
          [teamId]: {
            ...curr,
            taskIndex: nextIdx,
            taps: [],
            grid: {},
            taskStartedAt: now,
            finishedAt: isDone ? now : null,
            lastError: null,
          },
        },
      };
    });
    sound.tap();
  };

  const simulateFinishAll = () => {
    const now = Date.now();
    updateQuestData((prev) => {
      const s = prev as unknown as ChaosState;
      const nextProgress: Record<string, TeamChaosProgress> = { ...s.teamProgress };
      room.teams.forEach((t, i) => {
        const curr = nextProgress[t.id];
        if (!curr?.finishedAt) {
          nextProgress[t.id] = {
            taskIndex: s.tasks.length,
            taps: [],
            taskStartedAt: now,
            finishedAt: s.startedAt + 42000 + i * 7400 + Math.floor(Math.random() * 4000),
            resets: curr?.resets ?? Math.floor(Math.random() * 3),
            lastError: null,
          };
        }
      });
      return { ...s, teamProgress: nextProgress };
    });
    sound.success();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl border-2 border-[#282339] bg-[#DCEAF9]">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#282339]/70">
            {total} Coordinated Tasks · Sync Window: {state.windowMs}ms
          </p>
          <p className="text-lg font-display font-bold">Teams play all tasks simultaneously</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {room.mode === 'practice' && (
            <button
              type="button"
              onClick={simulateFinishAll}
              className="sq-btn bg-white px-3.5 py-2 text-xs"
            >
              <Play className="w-4 h-4" />
              Simulate All Finishes
            </button>
          )}
          <button
            type="button"
            onClick={() => completeQuest(computeChaosResults(state, room))}
            className="sq-btn bg-[#7655B5] text-white px-4 py-2 text-sm"
          >
            <Award className="w-4 h-4" />
            Finalize & Reveal Results
          </button>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {room.teams.map((team) => {
          const prog = state.teamProgress[team.id];
          const done = prog?.taskIndex ?? 0;
          const pct = Math.round((done / Math.max(1, total)) * 100);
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
                <span className="font-mono text-xs font-bold tabular-nums">
                  {prog?.finishedAt ? 'DONE' : `${done}/${total}`}
                </span>
              </div>
              <ProgressBar value={pct} color="#7655B5" />
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[#282339]/70 font-medium">
                  {prog?.finishedAt
                    ? formatElapsed(prog.finishedAt - state.startedAt)
                    : `Resets: ${prog?.resets ?? 0}`}
                </span>
                {room.mode === 'practice' && !prog?.finishedAt && (
                  <button
                    type="button"
                    onClick={() => simulateTeamStep(team.id)}
                    className="sq-btn bg-[#D9ED9D] px-2.5 py-1 text-[11px]"
                  >
                    +1 Task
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
  const [flashErr, setFlashErr] = useState(false);

  if (!currentPlayer?.teamId) {
    return <p className="text-center p-6 text-sm">Waiting for team assignment…</p>;
  }

  const teamId = currentPlayer.teamId;
  const teamMembers = room.players.filter((p) => p.teamId === teamId);
  const roleIdx = state.playerRoleMap[currentPlayer.id] ?? 0;
  const token = CHAOS_TOKENS[roleIdx % CHAOS_TOKENS.length];
  const prog = state.teamProgress[teamId];
  const task = prog && prog.taskIndex < state.tasks.length ? state.tasks[prog.taskIndex] : null;

  const grid = prog?.grid ?? {};

  const handleCellTap = (cellKey: string) => {
    if (!task || prog?.finishedAt) return;
    const now = Date.now();
    sound.tap();

    updateQuestData((prev) => {
      const s = prev as unknown as ChaosState;
      const curr = s.teamProgress[teamId];
      if (!curr || curr.finishedAt) return prev;
      const curTask = s.tasks[curr.taskIndex];
      if (!curTask) return prev;

      const nextGrid: Record<string, GridCellFill> = { ...(curr.grid ?? {}) };
      // Each player can ONLY fill their own colour (or toggle off their own cell)
      const existing = nextGrid[cellKey];
      if (existing && existing.playerId === currentPlayer.id) {
        delete nextGrid[cellKey];
        return {
          ...s,
          teamProgress: {
            ...s.teamProgress,
            [teamId]: { ...curr, grid: nextGrid, lastError: null },
          },
        };
      }

      nextGrid[cellKey] = {
        playerId: currentPlayer.id,
        roleIndex: roleIdx,
        bg: token.bg,
        symbol: token.symbol,
        letter: token.letter,
        label: token.label,
      };

      const safeSize = Math.max(1, teamMembers.length);
      const targetSeq = resolveSequence(curTask, safeSize);
      const nextTaps = [...curr.taps, { playerId: currentPlayer.id, roleIndex: roleIdx, at: now }];

      // Keep cell filled immediately wherever the player taps!
      const saveGrid = (lastError: string | null, bumpReset = false, resetTaps = false) => ({
        ...s,
        teamProgress: {
          ...s.teamProgress,
          [teamId]: {
            ...curr,
            grid: nextGrid,
            taps: resetTaps ? [] : nextTaps,
            resets: bumpReset ? curr.resets + 1 : curr.resets,
            lastError,
          },
        },
      });

      const advanceTask = () => {
        sound.success();
        const ni = curr.taskIndex + 1;
        return {
          ...s,
          teamProgress: {
            ...s.teamProgress,
            [teamId]: {
              taskIndex: ni,
              taps: [],
              grid: {},
              taskStartedAt: now,
              finishedAt: ni >= s.tasks.length ? now : null,
              resets: curr.resets,
              lastError: null,
            },
          },
        };
      };

      if (curTask.type === 'except_one') {
        const forbidden = targetSeq[0];
        if (roleIdx === forbidden) {
          sound.error();
          setFlashErr(true);
          window.setTimeout(() => setFlashErr(false), 450);
          return saveGrid('Forbidden colour tapped for this task!', true, true);
        }
        const uniqueRequired = teamMembers.filter((m) => (s.playerRoleMap[m.id] ?? 0) !== forbidden).length;
        const distinctHit = new Set(nextTaps.map((t) => t.playerId)).size;
        if (distinctHit >= Math.max(1, uniqueRequired)) return advanceTask();
        return saveGrid(null);
      }

      if (curTask.type === 'simultaneous') {
        const required = Array.from(new Set(targetSeq));
        const windowLimit = curTask.windowMs ?? s.windowMs;
        if (!required.includes(roleIdx)) {
          return saveGrid(null);
        }
        const freshTaps = nextTaps.filter((t) => now - t.at <= windowLimit);
        const hitSet = new Set(freshTaps.map((t) => t.roleIndex));
        if (required.every((r) => hitSet.has(r))) return advanceTask();
        return {
          ...s,
          teamProgress: {
            ...s.teamProgress,
            [teamId]: { ...curr, grid: nextGrid, taps: freshTaps, lastError: null },
          },
        };
      }

      // sequence / reverse / memory / pattern
      const expected = targetSeq[nextTaps.length - 1];
      if (roleIdx !== expected) {
        sound.error();
        setFlashErr(true);
        window.setTimeout(() => setFlashErr(false), 450);
        return saveGrid('Colour filled! Follow the task order to advance.', true, true);
      }
      if (nextTaps.length >= targetSeq.length) {
        return advanceTask();
      }
      return saveGrid(null);
    });
  };

  const clearMyCells = () => {
    updateQuestData((prev) => {
      const s = prev as unknown as ChaosState;
      const curr = s.teamProgress[teamId];
      if (!curr) return prev;
      const nextGrid: Record<string, GridCellFill> = {};
      for (const [k, v] of Object.entries(curr.grid ?? {})) {
        if (v.playerId !== currentPlayer.id) nextGrid[k] = v;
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

  if (prog?.finishedAt) {
    return (
      <div className="sq-card p-6 bg-[#D9ED9D] text-center space-y-2">
        <Zap className="w-12 h-12 mx-auto" />
        <h3 className="font-display font-extrabold text-3xl">Squad Finished!</h3>
        <p className="font-mono font-bold text-xl tabular-nums">
          {formatElapsed(prog.finishedAt - state.startedAt)}
        </p>
        <p className="text-sm text-[#282339]/80">Watch the big screen as other teams wrap up!</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs font-bold text-[#282339]/70 px-1">
        <span>Task {(prog?.taskIndex ?? 0) + 1} of {state.tasks.length}</span>
        <span>{task?.title}</span>
      </div>

      {/* Player's Assigned Colour Bar */}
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

      {prog?.lastError && (
        <div className="p-2.5 rounded-xl border-2 border-[#282339] bg-[#F8DCD6] text-xs font-bold text-center flex items-center justify-center gap-1.5 sq-animate-shake">
          <RotateCcw className="w-3.5 h-3.5" /> {prog.lastError}
        </div>
      )}

      {/* Empty Interactive Team Colour Grid */}
      <div
        className={`grid grid-cols-4 gap-2 p-2.5 rounded-2xl border-3 border-[#282339] bg-white shadow-[5px_5px_0px_#282339] ${
          flashErr ? 'sq-animate-shake' : ''
        }`}
      >
        {Array.from({ length: GRID_SIZE * GRID_SIZE }, (_, idx) => {
          const row = Math.floor(idx / GRID_SIZE);
          const col = idx % GRID_SIZE;
          const key = `${row}-${col}`;
          const cell = grid[key];
          const isMine = cell?.playerId === currentPlayer.id;
          return (
            <button
              key={key}
              type="button"
              onClick={() => handleCellTap(key)}
              aria-label={cell ? `${cell.label} cell ${row + 1},${col + 1}` : `Empty cell ${row + 1},${col + 1}`}
              className={`aspect-square rounded-xl border-2 border-[#282339] flex flex-col items-center justify-center transition-transform active:scale-95 cursor-pointer select-none ${
                cell
                  ? isMine
                    ? 'shadow-[inset_0_0_0_2px_#282339]'
                    : ''
                  : 'bg-[#FAF9FC] hover:bg-[#F3F1F7]'
              }`}
              style={cell ? { backgroundColor: cell.bg } : undefined}
            >
              {cell ? (
                <>
                  <span className="text-xl leading-none font-bold">{cell.symbol}</span>
                  <span className="font-mono text-[10px] font-extrabold leading-tight">{cell.letter}</span>
                </>
              ) : null}
            </button>
          );
        })}
      </div>

      <p className="text-center text-xs font-medium text-[#282339]/70">
        Tap any cell on the grid to fill it with your colour ({token.label}).
      </p>

      {room.mode === 'practice' && task ? (
        <div className="p-3 rounded-xl border-2 border-[#282339] bg-[#DCEAF9] space-y-2 text-xs">
          <div className="font-bold text-[#282339]">Practice Cue: {task.instruction}</div>
          <div className="flex flex-wrap gap-1.5">
            {resolveSequence(task, Math.max(1, teamMembers.length)).map((ri, i) => {
              const tok = CHAOS_TOKENS[ri % CHAOS_TOKENS.length];
              return (
                <span
                  key={`${ri}-${i}`}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-[#282339] font-bold ${
                    task.type === 'except_one' ? 'line-through opacity-80' : ''
                  }`}
                  style={{ backgroundColor: tok.bg }}
                >
                  {tok.symbol} {tok.label}
                </span>
              );
            })}
          </div>
        </div>
      ) : (
        <p className="text-center text-xs font-medium text-[#282339]/70">
          Look up at the big screen for your team’s active instruction.
        </p>
      )}
    </div>
  );
};

const ChaosDisplayView: React.FC<QuestContextProps> = ({ room, questState }) => {
  const state = questState.data as unknown as ChaosState;
  const [tick, setTick] = useState(Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setTick(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  const total = state.tasks.length;
  const rows = room.teams
    .map((team) => {
      const members = room.players.filter((p) => p.teamId === team.id);
      const prog = state.teamProgress[team.id];
      const task = prog && prog.taskIndex < total ? state.tasks[prog.taskIndex] : null;
      const done = prog?.taskIndex ?? 0;
      const pct = Math.round((done / Math.max(1, total)) * 100);
      const hiddenMemory =
        task?.type === 'memory' && prog && tick - prog.taskStartedAt > (task.displayMs ?? 3500);
      return { team, members: members.length, prog, task, done, pct, hiddenMemory };
    })
    .sort((a, b) => {
      if (a.prog?.finishedAt && b.prog?.finishedAt) return a.prog.finishedAt - b.prog.finishedAt;
      if (a.prog?.finishedAt) return -1;
      if (b.prog?.finishedAt) return 1;
      return b.done - a.done;
    });

  return (
    <div className="space-y-5">
      <div className="grid gap-4 max-w-6xl mx-auto">
        {rows.map(({ team, members, prog, task, done, pct, hiddenMemory }, idx) => (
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
                  <div className="text-xs font-bold text-[#7655B5]">
                    {prog?.finishedAt
                      ? `Completed in ${formatElapsed(prog.finishedAt - state.startedAt)}`
                      : `Task ${done + 1}/${total} · ${task?.title ?? ''}`}
                  </div>
                </div>
              </div>

              <div className="font-mono font-bold text-xl tabular-nums">
                {pct}% · {formatElapsed((prog?.finishedAt ?? tick) - state.startedAt)}
              </div>
            </div>

            <ProgressBar value={pct} color="#7655B5" height="h-4" />

            {task && !prog?.finishedAt && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="font-display font-bold text-base text-[#282339]/85">{task.instruction}</p>
                <div className="flex items-center gap-2 flex-wrap">
                  {hiddenMemory ? (
                    <span className="font-mono font-bold text-sm px-3 py-1.5 rounded-lg border-2 border-[#282339] bg-[#FAF0B8]">
                      Pattern Hidden — Tap from Memory!
                    </span>
                  ) : (
                    task.roleIndices.map((ri, i) => {
                      const tok = CHAOS_TOKENS[ri % Math.max(1, Math.min(members || 5, CHAOS_TOKENS.length))];
                      return (
                        <span
                          key={`${ri}-${i}`}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border-2 border-[#282339] font-display font-bold text-sm ${
                            task.type === 'except_one' ? 'line-through opacity-80' : ''
                          }`}
                          style={{ backgroundColor: tok.bg }}
                        >
                          {tok.symbol} {tok.letter} {tok.label}
                        </span>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export const colourChaosModule: QuestModule = {
  id: 'colour-chaos',
  name: 'Colour Chaos',
  shortTagline: 'Fast hands. Loud teamwork.',
  description: 'Every teammate receives a unique colour-symbol token. Complete sequences, reverse chains, simultaneous sync taps, and memory patterns faster than rival teams.',
  instructions: [
    'Each player sees one large colour + symbol button on their phone.',
    'Follow the live task shown for your team on the projector (sequence, reverse, sync pair, except-one, or memory flash).',
    'Wrong taps only reset the current task — never the whole quest!',
    'Teams completing all tasks are ranked by exact finishing time.',
  ],
  categories: ['Teamwork', 'Communication', 'Entertainment'],
  skillsUnlocked: 'Having capable individuals is not enough. Great teams need timing, coordination and communication.',
  estimatedDurationMin: 6,
  minParticipants: 3,
  maxParticipants: 120,
  teamSizeRequirement: 'Minimum 3 players per team; tasks automatically map to actual team size.',
  visualIdentity: {
    pastelBg: '#DCEAF9',
    accentColor: '#7655B5',
    borderColor: '#282339',
    iconName: 'Palette',
    badgeLabel: 'Quest 02',
  },
  defaultEnabled: true,
  defaultRounds: 6,
  defaultConfig: {
    timeLimits: { quest: 180, simultWindowMs: 1800 },
  },
  defaultScoringWeights: { tasksCompleted: 1, completionTime: 1 },
  phases: [{ id: 'play', label: 'Live Relay' }],
  createInitialState: (room, item) => {
    const count = Math.max(2, Math.min(12, item.rounds || 6));
    const tasks = DEFAULT_CHAOS_TASKS.slice(0, count);
    const playerRoleMap: Record<string, number> = {};
    for (const team of room.teams) {
      room.players
        .filter((p) => p.teamId === team.id)
        .forEach((p, idx) => {
          playerRoleMap[p.id] = idx;
        });
    }
    const now = Date.now();
    const teamProgress: Record<string, TeamChaosProgress> = {};
    for (const team of room.teams) {
      teamProgress[team.id] = {
        taskIndex: 0,
        taps: [],
        taskStartedAt: now,
        finishedAt: null,
        resets: 0,
        lastError: null,
      };
    }
    return {
      tasks,
      startedAt: now,
      playerRoleMap,
      teamProgress,
      windowMs: Number(item.config.timeLimits?.simultWindowMs ?? 1800),
    };
  },
  HostView: ChaosHostView,
  PlayerView: ChaosPlayerView,
  DisplayView: ChaosDisplayView,
};
