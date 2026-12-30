import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Check,
  ChevronRight,
  Eye,
  EyeOff,
  Play,
  RefreshCw,
  SkipForward,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  DEFAULT_PICTURE_PERFECT_SETS,
  type PicturePerfectDifficulty,
  type PicturePerfectOption,
  type PicturePerfectSet,
} from '../../data/picturePerfectContent';
import { computeCompetitionRanks } from '../../engine/scoring';
import type { QuestContextProps, QuestModule, RoomState } from '../../engine/types';
import { ProgressBar } from '../../components/SharedUI';
import { sound } from '../../engine/sound';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export interface PicturePerfectRoundRecord {
  roundKey: string;
  teamId: string;
  cycleIndex: number; // 0 = first round for every team, 1 = second round, etc.
  communicatorId: string;
  setId: string;
  targetImageId: string; // image ID, never letter!
  displayOrder: string[]; // fixed A, B, C, D order shown on Common Display (image IDs)
  guesses: Record<string, string>; // guesserPlayerId -> imageId
  eligibleGuesserIds: string[];
  correctCount: number;
  totalEligible: number;
  durationMs: number;
  completedAt: number;
}

export interface PicturePerfectState {
  cyclesPerTeam: number;
  roundTimeSec: number;
  difficulty: PicturePerfectDifficulty | 'all';
  activeCycleIndex: number; // 0..cyclesPerTeam-1
  activeTeamIndex: number; // 0..teams.length-1
  currentCommunicatorId: string | null;
  currentSetId: string | null;
  currentTargetImageId: string | null;
  currentDisplayOrder: string[]; // image IDs in A, B, C, D order on Common Display
  currentGuesses: Record<string, string>; // guesserPlayerId -> chosen imageId
  roundStartedAt: number | null;
  roundEnded: boolean;
  usedSetIds: string[];
  communicatorHistoryByTeam: Record<string, string[]>;
  roundsCompleted: PicturePerfectRoundRecord[];
  teamStats: Record<string, { correct: number; eligible: number; totalDurationMs: number; roundsPlayed: number }>;
}

export const PICTURE_PERFECT_REFLECTION_QUESTION =
  'What details did you assume were obvious, but your teammates interpreted differently?';

export function getAllPicturePerfectSets(customContent: unknown): PicturePerfectSet[] {
  const custom = Array.isArray((customContent as { sets?: PicturePerfectSet[] })?.sets)
    ? ((customContent as { sets: PicturePerfectSet[] }).sets)
    : [];
  return [...DEFAULT_PICTURE_PERFECT_SETS, ...custom];
}

function getFilteredSets(all: PicturePerfectSet[], difficulty: PicturePerfectDifficulty | 'all'): PicturePerfectSet[] {
  if (difficulty === 'all') return all;
  const filtered = all.filter((s) => s.difficulty === difficulty);
  return filtered.length > 0 ? filtered : all;
}

// Deterministic per-(seed) shuffle so each Guesser sees an independent A/B/C/D order
// that stays stable across re-renders and reconnects.
function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededShuffle<T>(items: T[], seed: string): T[] {
  const arr = [...items];
  let s = hashString(seed) || 1;
  for (let i = arr.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function pickNextCommunicator(
  room: RoomState,
  teamId: string,
  historyByTeam: Record<string, string[]>
): string | null {
  const members = room.players.filter((p) => p.teamId === teamId);
  if (members.length === 0) return null;
  const used = new Set(historyByTeam[teamId] ?? []);
  const eligible = members.filter((m) => !used.has(m.id));
  const pool = eligible.length > 0 ? eligible : members;
  return pool[Math.floor(Math.random() * pool.length)].id;
}

function pickNextSet(
  pool: PicturePerfectSet[],
  usedSetIds: string[],
  excludeSetId?: string | null
): PicturePerfectSet {
  const unused = pool.filter((s) => !usedSetIds.includes(s.id) && s.id !== excludeSetId);
  if (unused.length > 0) return unused[Math.floor(Math.random() * unused.length)];
  const fallback = pool.filter((s) => s.id !== excludeSetId);
  const finalPool = fallback.length > 0 ? fallback : pool;
  return finalPool[Math.floor(Math.random() * finalPool.length)];
}

function buildRoundSetup(
  room: RoomState,
  allSets: PicturePerfectSet[],
  difficulty: PicturePerfectDifficulty | 'all',
  teamId: string,
  cycleIndex: number,
  teamIndex: number,
  usedSetIds: string[],
  historyByTeam: Record<string, string[]>,
  preferredCommunicatorId?: string | null,
  excludeSetId?: string | null
) {
  const pool = getFilteredSets(allSets, difficulty);
  const set = pickNextSet(pool, usedSetIds, excludeSetId);
  const members = room.players.filter((p) => p.teamId === teamId);
  const commId =
    preferredCommunicatorId && members.some((m) => m.id === preferredCommunicatorId)
      ? preferredCommunicatorId
      : pickNextCommunicator(room, teamId, historyByTeam);
  const displayOrder = seededShuffle(
    set.options.map((o) => o.id),
    `${room.code}-${set.id}-${cycleIndex}-${teamIndex}-${Date.now()}`
  );
  const targetOption = set.options[Math.floor(Math.random() * set.options.length)];
  return {
    set,
    commId,
    targetImageId: targetOption.id,
    displayOrder,
  };
}

function computePicturePerfectResults(state: PicturePerfectState, room: RoomState) {
  return computeCompetitionRanks(
    room.teams.map((team) => {
      const stats = state.teamStats[team.id] ?? {
        correct: 0,
        eligible: 0,
        totalDurationMs: 0,
        roundsPlayed: 0,
      };
      const accuracy =
        stats.eligible > 0 ? Math.round((stats.correct / stats.eligible) * 1000) / 10 : 0;
      const tieMs = stats.roundsPlayed > 0 ? stats.totalDurationMs : null;
      return {
        teamId: team.id,
        rawScore: accuracy,
        rawLabel: `${accuracy}% (${stats.correct}/${stats.eligible})`,
        tieBreakerMs: tieMs,
        breakdown: {
          Accuracy: `${accuracy}%`,
          Correct: `${stats.correct}/${stats.eligible}`,
          Rounds: stats.roundsPlayed,
          Time: tieMs != null ? `${(tieMs / 1000).toFixed(1)}s` : '—',
        },
      };
    })
  );
}

// Shared resilient image renderer with clean fallback container
const ChallengeImage: React.FC<{
  option: PicturePerfectOption;
  alt: string;
  className?: string;
}> = ({ option, alt, className = '' }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [option.imageUrl]);

  if (failed) {
    return (
      <div
        className={`flex items-center justify-center bg-[#E6DBFA] text-[#282339] text-xs font-bold p-3 text-center ${className}`}
      >
        Image unavailable
      </div>
    );
  }

  return (
    <img
      src={option.imageUrl}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover bg-white ${className}`}
    />
  );
};

// =========================================================================
// HOST VIEW
// =========================================================================
const PicturePerfectHostView: React.FC<QuestContextProps> = ({
  room,
  lineupItem,
  questState,
  updateQuestData,
  setQuestPhase,
  updateQuestState,
  completeQuest,
}) => {
  const state = questState.data as unknown as PicturePerfectState;
  const allSets = useMemo(
    () => getAllPicturePerfectSets(room.customContent['picture-perfect']),
    [room.customContent]
  );
  const [showHostPreview, setShowHostPreview] = useState(false);

  const activeTeam = room.teams[state.activeTeamIndex] ?? room.teams[0];
  const teamMembers = activeTeam ? room.players.filter((p) => p.teamId === activeTeam.id) : [];
  const activeSet = allSets.find((s) => s.id === state.currentSetId) ?? allSets[0];
  const commPlayer = room.players.find((p) => p.id === state.currentCommunicatorId) ?? null;
  const eligibleGuessers = teamMembers.filter((m) => m.id !== state.currentCommunicatorId);
  const submittedCount = eligibleGuessers.filter((g) => Boolean(state.currentGuesses[g.id])).length;
  const roundSec = Number(lineupItem.config.timeLimits?.round ?? state.roundTimeSec ?? 20);
  const totalCycles = Math.max(1, Number(lineupItem.rounds || state.cyclesPerTeam || 2));

  const applyAtomic = (
    dataUpdater: (prev: Record<string, unknown>) => Record<string, unknown>,
    phase: string,
    timerDurationSec: number | null
  ) => {
    if (updateQuestState) {
      updateQuestState({ dataUpdater, phase, timerDurationSec });
    } else {
      updateQuestData(dataUpdater);
      setQuestPhase(phase, timerDurationSec);
    }
  };

  const startRound = () => {
    const now = Date.now();
    applyAtomic(
      (prev) => ({
        ...prev,
        roundStartedAt: now,
        roundEnded: false,
        currentGuesses: {},
      }),
      'active',
      roundSec
    );
    sound.tap();
  };

  const endRoundAndReveal = () => {
    const now = Date.now();
    applyAtomic(
      (prev) => {
        const s = prev as unknown as PicturePerfectState;
        if (s.roundEnded) return prev;
        const team = room.teams[s.activeTeamIndex];
        if (!team || !s.currentSetId || !s.currentTargetImageId) return prev;
        const members = room.players.filter((p) => p.teamId === team.id);
        const guessers = members.filter((m) => m.id !== s.currentCommunicatorId);
        const correctCount = guessers.filter(
          (g) => s.currentGuesses[g.id] === s.currentTargetImageId
        ).length;
        const totalEligible = guessers.length;
        const started = s.roundStartedAt ?? now;
        const maxMs = Math.max(1, (s.roundTimeSec || roundSec) * 1000);
        const durationMs = Math.min(maxMs, Math.max(0, now - started));

        const roundKey = `${s.activeCycleIndex}-${team.id}-${s.currentSetId}`;
        const record: PicturePerfectRoundRecord = {
          roundKey,
          teamId: team.id,
          cycleIndex: s.activeCycleIndex,
          communicatorId: s.currentCommunicatorId ?? '',
          setId: s.currentSetId,
          targetImageId: s.currentTargetImageId,
          displayOrder: s.currentDisplayOrder,
          guesses: { ...s.currentGuesses },
          eligibleGuesserIds: guessers.map((g) => g.id),
          correctCount,
          totalEligible,
          durationMs,
          completedAt: now,
        };

        const prevTeamStat = s.teamStats[team.id] ?? {
          correct: 0,
          eligible: 0,
          totalDurationMs: 0,
          roundsPlayed: 0,
        };
        const prevHist = s.communicatorHistoryByTeam[team.id] ?? [];
        const membersCount = members.length;
        let nextHist = s.currentCommunicatorId
          ? Array.from(new Set([...prevHist, s.currentCommunicatorId]))
          : prevHist;
        if (membersCount > 0 && nextHist.length >= membersCount) {
          nextHist = []; // reset cycle after everyone has communicated once
        }

        return {
          ...s,
          roundEnded: true,
          usedSetIds: Array.from(new Set([...s.usedSetIds, s.currentSetId])),
          communicatorHistoryByTeam: {
            ...s.communicatorHistoryByTeam,
            [team.id]: nextHist,
          },
          roundsCompleted: [...s.roundsCompleted, record],
          teamStats: {
            ...s.teamStats,
            [team.id]: {
              correct: prevTeamStat.correct + correctCount,
              eligible: prevTeamStat.eligible + totalEligible,
              totalDurationMs: prevTeamStat.totalDurationMs + durationMs,
              roundsPlayed: prevTeamStat.roundsPlayed + 1,
            },
          },
        };
      },
      'reveal',
      null
    );
    sound.twist();
  };

  // Auto-end round when timer expires while in active phase
  useEffect(() => {
    if (questState.phase !== 'active' || questState.timer.paused || !questState.timer.endsAt) {
      return undefined;
    }
    const remaining = questState.timer.endsAt - Date.now();
    const id = window.setTimeout(() => {
      endRoundAndReveal();
    }, Math.max(50, remaining + 100));
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questState.phase, questState.timer.endsAt, questState.timer.paused]);

  const advanceToTeam = (teamIdx: number, cycleIdx: number) => {
    const targetTeam = room.teams[teamIdx];
    if (!targetTeam) return;
    applyAtomic(
      (prev) => {
        const s = prev as unknown as PicturePerfectState;
        const setup = buildRoundSetup(
          room,
          allSets,
          s.difficulty,
          targetTeam.id,
          cycleIdx,
          teamIdx,
          s.usedSetIds,
          s.communicatorHistoryByTeam,
          null,
          s.currentSetId
        );
        return {
          ...s,
          activeCycleIndex: cycleIdx,
          activeTeamIndex: teamIdx,
          currentCommunicatorId: setup.commId,
          currentSetId: setup.set.id,
          currentTargetImageId: setup.targetImageId,
          currentDisplayOrder: setup.displayOrder,
          currentGuesses: {},
          roundStartedAt: null,
          roundEnded: false,
        };
      },
      'announce',
      null
    );
    sound.tap();
  };

  const nextTurn = () => {
    const nextTeamIdx = state.activeTeamIndex + 1;
    if (nextTeamIdx < room.teams.length) {
      advanceToTeam(nextTeamIdx, state.activeCycleIndex);
    } else if (state.activeCycleIndex + 1 < totalCycles) {
      advanceToTeam(0, state.activeCycleIndex + 1);
    } else {
      completeQuest(computePicturePerfectResults(state, room));
    }
  };

  const skipImageSet = () => {
    if (!activeTeam) return;
    updateQuestData((prev) => {
      const s = prev as unknown as PicturePerfectState;
      const setup = buildRoundSetup(
        room,
        allSets,
        s.difficulty,
        activeTeam.id,
        s.activeCycleIndex,
        s.activeTeamIndex,
        [...s.usedSetIds, ...(s.currentSetId ? [s.currentSetId] : [])],
        s.communicatorHistoryByTeam,
        s.currentCommunicatorId,
        s.currentSetId
      );
      return {
        ...s,
        currentSetId: setup.set.id,
        currentTargetImageId: setup.targetImageId,
        currentDisplayOrder: setup.displayOrder,
        currentGuesses: {},
        roundEnded: false,
      };
    });
    sound.tap();
  };

  const simulateRemainingGuesses = () => {
    updateQuestData((prev) => {
      const s = prev as unknown as PicturePerfectState;
      if (!s.currentSetId || !s.currentTargetImageId) return prev;
      const team = room.teams[s.activeTeamIndex];
      if (!team) return prev;
      const members = room.players.filter((p) => p.teamId === team.id);
      const guessers = members.filter((m) => m.id !== s.currentCommunicatorId);
      const guesses = { ...s.currentGuesses };
      for (const g of guessers) {
        if (guesses[g.id]) continue;
        const pickCorrect = Math.random() < 0.7;
        if (pickCorrect) {
          guesses[g.id] = s.currentTargetImageId;
        } else {
          const others = s.currentDisplayOrder.filter((id) => id !== s.currentTargetImageId);
          guesses[g.id] = others[Math.floor(Math.random() * others.length)] ?? s.currentTargetImageId;
        }
      }
      return { ...s, currentGuesses: guesses };
    });
    sound.success();
  };

  const isLastScheduledTurn =
    state.activeTeamIndex + 1 >= room.teams.length && state.activeCycleIndex + 1 >= totalCycles;

  const targetOption = activeSet?.options.find((o) => o.id === state.currentTargetImageId) ?? null;

  return (
    <div className="space-y-5">
      {/* Phase Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl border-2 border-[#282339] bg-[#E6DBFA]">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#282339]/70">
            Round {state.activeCycleIndex + 1}/{totalCycles} · {activeTeam?.name} · Phase: {questState.phase}
          </p>
          <p className="text-lg font-display font-bold">
            {questState.phase === 'announce'
              ? `Communicator: ${commPlayer?.name ?? 'Select a player'}`
              : questState.phase === 'active'
                ? `${submittedCount}/${eligibleGuessers.length} Guessers Submitted`
                : 'Answer Revealed! Check results on the big screen.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {questState.phase === 'announce' && (
            <>
              <button type="button" onClick={skipImageSet} className="sq-btn bg-white px-3.5 py-2 text-xs">
                <SkipForward className="w-4 h-4" /> Skip Image Set
              </button>
              <button
                type="button"
                onClick={startRound}
                className="sq-btn bg-[#7655B5] text-white px-4 py-2 text-sm"
              >
                <Play className="w-4 h-4" /> Start {roundSec}s Round
              </button>
            </>
          )}

          {questState.phase === 'active' && (
            <>
              {room.mode === 'practice' && (
                <button
                  type="button"
                  onClick={simulateRemainingGuesses}
                  className="sq-btn bg-white px-3.5 py-2 text-xs"
                >
                  <Users className="w-4 h-4" /> Simulate Guesses
                </button>
              )}
              <button
                type="button"
                onClick={endRoundAndReveal}
                className="sq-btn bg-[#EAAE71] px-4 py-2 text-sm"
              >
                <Eye className="w-4 h-4" /> End Round & Reveal
              </button>
            </>
          )}

          {questState.phase === 'reveal' && (
            <button
              type="button"
              onClick={nextTurn}
              className="sq-btn bg-[#7655B5] text-white px-4 py-2 text-sm"
            >
              {isLastScheduledTurn ? (
                <>
                  <Award className="w-4 h-4" /> Finalize Quest Scores
                </>
              ) : (
                <>
                  Next Team <ChevronRight className="w-4 h-4" />
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => completeQuest(computePicturePerfectResults(state, room))}
            className="sq-btn bg-white px-3 py-2 text-xs"
          >
            <Award className="w-3.5 h-3.5" /> End Quest Early
          </button>
        </div>
      </div>

      {/* Host Controls: Active Team, Communicator Override & Difficulty */}
      <div className="grid md:grid-cols-3 gap-4">
        <div className="sq-card-sm p-4 space-y-2">
          <label className="text-xs font-bold uppercase tracking-wider text-[#282339]/65 block">
            Active Team
          </label>
          <select
            value={state.activeTeamIndex}
            onChange={(e) => advanceToTeam(Number(e.target.value), state.activeCycleIndex)}
            className="sq-input py-2 text-sm"
          >
            {room.teams.map((t, idx) => (
              <option key={t.id} value={idx}>
                {t.name}
              </option>
            ))}
          </select>
        </div>

        <div className="sq-card-sm p-4 space-y-2">
          <label className="text-xs font-bold uppercase tracking-wider text-[#282339]/65 block">
            Communicator (No Repeats Until Cycled)
          </label>
          <div className="flex gap-2">
            <select
              value={state.currentCommunicatorId ?? ''}
              onChange={(e) => {
                const cid = e.target.value;
                updateQuestData((prev) => ({
                  ...prev,
                  currentCommunicatorId: cid,
                  currentGuesses: {},
                }));
              }}
              className="sq-input py-2 text-sm flex-1"
            >
              {teamMembers.length === 0 ? (
                <option value="">No players in team</option>
              ) : (
                teamMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))
              )}
            </select>
            <button
              type="button"
              onClick={() => {
                if (!activeTeam) return;
                const next = pickNextCommunicator(room, activeTeam.id, state.communicatorHistoryByTeam);
                if (next) {
                  updateQuestData((prev) => ({
                    ...prev,
                    currentCommunicatorId: next,
                    currentGuesses: {},
                  }));
                  sound.tap();
                }
              }}
              className="sq-btn bg-white px-2.5"
              title="Pick random eligible communicator"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="sq-card-sm p-4 space-y-2">
          <label className="text-xs font-bold uppercase tracking-wider text-[#282339]/65 block">
            Difficulty Filter
          </label>
          <select
            value={state.difficulty}
            onChange={(e) => {
              const diff = e.target.value as PicturePerfectDifficulty | 'all';
              updateQuestData((prev) => ({ ...prev, difficulty: diff }));
            }}
            className="sq-input py-2 text-sm"
          >
            <option value="all">All Difficulties (20 sets)</option>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>
        </div>
      </div>

      {/* Private Host Challenge Preview (collapsed by default so audience/screen shares can't peek) */}
      {activeSet && (
        <div className="sq-card-sm p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-display font-bold text-sm">
                Image Set: {activeSet.title}
              </span>
              <span className="text-xs text-[#282339]/65 ml-2 capitalize">
                {activeSet.theme} · {activeSet.difficulty}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowHostPreview((v) => !v)}
              className="sq-btn bg-white px-3 py-1.5 text-xs"
            >
              {showHostPreview ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {showHostPreview ? 'Hide Preview' : 'Host Eyes Only: Preview'}
            </button>
          </div>

          {showHostPreview && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              {state.currentDisplayOrder.map((optId, idx) => {
                const opt = activeSet.options.find((o) => o.id === optId);
                if (!opt) return null;
                const isTarget = opt.id === targetOption?.id;
                return (
                  <div
                    key={opt.id}
                    className={`rounded-xl border-2 p-1.5 space-y-1 ${
                      isTarget ? 'border-[#282339] bg-[#D9ED9D]' : 'border-[#282339]/25 bg-white'
                    }`}
                  >
                    <ChallengeImage option={opt} alt={opt.label} className="w-full aspect-square rounded-lg" />
                    <div className="flex items-center justify-between text-[11px] font-bold px-1">
                      <span>Display {OPTION_LETTERS[idx]}</span>
                      {isTarget && <span className="text-[#282339]">TARGET</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Cumulative Team Progress */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {room.teams.map((team, idx) => {
          const st = state.teamStats[team.id] ?? { correct: 0, eligible: 0, totalDurationMs: 0, roundsPlayed: 0 };
          const acc = st.eligible > 0 ? Math.round((st.correct / st.eligible) * 100) : 0;
          return (
            <div
              key={team.id}
              className={`sq-card-sm p-4 space-y-2 ${idx === state.activeTeamIndex ? 'bg-[#E6DBFA]/55' : ''}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display font-bold truncate">{team.name}</span>
                <span className="font-mono text-xs font-bold tabular-nums">
                  {st.roundsPlayed}/{totalCycles} rounds
                </span>
              </div>
              <ProgressBar value={acc} color="#7655B5" />
              <div className="flex items-center justify-between text-xs text-[#282339]/75 font-medium tabular-nums">
                <span>Accuracy: {acc}% ({st.correct}/{st.eligible})</span>
                <span>{st.roundsPlayed > 0 ? `${(st.totalDurationMs / 1000).toFixed(1)}s` : '—'}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Host Reflection Prompt */}
      <div className="p-4 rounded-2xl border-2 border-[#282339]/25 bg-[#FAF0B8]/50 text-xs">
        <span className="font-bold text-[#282339]">Optional Reflection Question: </span>
        “{PICTURE_PERFECT_REFLECTION_QUESTION}”
      </div>
    </div>
  );
};

// =========================================================================
// PLAYER VIEW (Strict privacy: Communicator sees 1 image; Guessers see shuffled A-D)
// =========================================================================
const PicturePerfectPlayerView: React.FC<QuestContextProps> = ({
  room,
  questState,
  currentPlayer,
  updateQuestData,
}) => {
  const state = questState.data as unknown as PicturePerfectState;
  const allSets = useMemo(
    () => getAllPicturePerfectSets(room.customContent['picture-perfect']),
    [room.customContent]
  );

  if (!currentPlayer?.teamId) {
    return <p className="text-center p-6 text-sm">Waiting for team assignment…</p>;
  }

  const activeTeam = room.teams[state.activeTeamIndex];
  const isMyTeam = activeTeam?.id === currentPlayer.teamId;
  const isCommunicator = isMyTeam && state.currentCommunicatorId === currentPlayer.id;
  const activeSet = allSets.find((s) => s.id === state.currentSetId) ?? allSets[0];

  // Independently shuffle the 4 options per Guesser (stable for this round + player)
  const playerOptions = useMemo(() => {
    if (!activeSet) return [];
    const roundSeed = `${room.code}-${state.activeCycleIndex}-${state.activeTeamIndex}-${activeSet.id}-${currentPlayer.id}`;
    return seededShuffle([...activeSet.options], roundSeed);
  }, [room.code, state.activeCycleIndex, state.activeTeamIndex, activeSet, currentPlayer.id]);

  const timerExpired =
    questState.phase === 'active' &&
    questState.timer.endsAt != null &&
    !questState.timer.paused &&
    Date.now() >= questState.timer.endsAt;

  const isLocked = questState.phase !== 'active' || state.roundEnded || timerExpired;
  const myChoiceId = state.currentGuesses[currentPlayer.id] ?? null;

  if (!isMyTeam) {
    return (
      <div className="sq-card p-6 text-center space-y-2 bg-[#E6DBFA]/50">
        <h3 className="font-display font-extrabold text-2xl">
          Watch {activeTeam?.name ?? 'the active team'}!
        </h3>
        <p className="text-sm text-[#282339]/75">
          Listen along while their Communicator describes the secret image. Your team plays next!
        </p>
      </div>
    );
  }

  // Private role reveal before round starts
  if (questState.phase === 'announce') {
    return (
      <div className={`sq-card p-6 text-center space-y-3 ${isCommunicator ? 'bg-[#D9ED9D]' : 'bg-[#E6DBFA]'}`}>
        <p className="text-xs font-bold uppercase tracking-wider text-[#282339]/70">
          Your Private Role
        </p>
        <h3 className="font-display font-extrabold text-3xl">
          {isCommunicator ? 'You are the Communicator!' : 'You are a Guesser!'}
        </h3>
        <p className="text-sm font-medium text-[#282339]/85">
          {isCommunicator
            ? 'Turn away from the big screen! When the timer starts, describe your secret image verbally without showing your phone.'
            : 'Listen carefully to your Communicator. Four shuffled image options will appear on your phone when the timer starts.'}
        </p>
      </div>
    );
  }

  // Communicator view: ONLY their single target image (never sees the other 3 or option letter!)
  if (isCommunicator) {
    const targetOpt = activeSet?.options.find((o) => o.id === state.currentTargetImageId);
    return (
      <div className="space-y-4">
        <div className="p-3 rounded-xl border-2 border-[#282339] bg-[#D9ED9D] text-center">
          <p className="font-display font-extrabold text-base">
            Communicator · Describe this image!
          </p>
          <p className="text-xs text-[#282339]/80">
            Keep your screen hidden from teammates and face away from the projector.
          </p>
        </div>

        {targetOpt && (
          <div className="sq-card p-3 bg-white">
            <ChallengeImage
              option={targetOpt}
              alt="Secret image to describe"
              className="w-full aspect-square rounded-xl border-2 border-[#282339]"
            />
          </div>
        )}

        {questState.phase === 'reveal' && (
          <div className="p-3 rounded-xl border-2 border-[#282339] bg-[#E6DBFA] text-center text-sm font-bold">
            Round complete! Turn around to see the reveal on the big screen.
          </div>
        )}
      </div>
    );
  }

  // Guesser reveal view (after round ends)
  if (questState.phase === 'reveal') {
    const gotIt = myChoiceId === state.currentTargetImageId;
    return (
      <div className={`sq-card p-6 text-center space-y-2 ${gotIt ? 'bg-[#D9ED9D]' : 'bg-[#F8DCD6]'}`}>
        <h3 className="font-display font-extrabold text-3xl">
          {gotIt ? 'Spot On!' : myChoiceId ? 'So Close!' : 'Time Up!'}
        </h3>
        <p className="text-sm font-medium text-[#282339]/85">
          {gotIt
            ? 'You matched the exact image! +1 point for your team.'
            : 'Check the big screen to see which detail differed.'}
        </p>
      </div>
    );
  }

  // Guesser active view: 4 independently shuffled options labeled A, B, C, D
  const selectImage = (imageId: string) => {
    if (isLocked) return;
    updateQuestData((prev) => {
      const s = prev as unknown as PicturePerfectState;
      if (s.roundEnded) return prev;
      return {
        ...s,
        currentGuesses: {
          ...s.currentGuesses,
          [currentPlayer.id]: imageId,
        },
      };
    });
    sound.tap();
  };

  return (
    <div className="space-y-3">
      <div className="p-3 rounded-xl border-2 border-[#282339] bg-[#E6DBFA] text-center">
        <p className="font-display font-bold text-sm">
          {myChoiceId ? 'Answer selected — tap another to change before time runs out' : 'Listen & pick the exact matching image'}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {playerOptions.map((opt, idx) => {
          const picked = myChoiceId === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              disabled={isLocked}
              onClick={() => selectImage(opt.id)}
              className={`relative rounded-2xl border-3 p-1.5 transition-transform active:scale-[0.98] cursor-pointer bg-white ${
                picked
                  ? 'border-[#282339] bg-[#D9ED9D] shadow-[4px_4px_0px_#282339]'
                  : 'border-[#282339] hover:bg-[#E6DBFA]/40'
              }`}
            >
              <ChallengeImage
                option={opt}
                alt={`Option ${OPTION_LETTERS[idx]}`}
                className="w-full aspect-square rounded-xl"
              />
              <div className="flex items-center justify-between px-1.5 pt-1.5">
                <span className="font-mono font-extrabold text-sm">{OPTION_LETTERS[idx]}</span>
                {picked && (
                  <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#282339]">
                    <Check className="w-3.5 h-3.5" /> Selected
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

// =========================================================================
// COMMON DISPLAY (Strict single 16:9 screen, zero scrolling!)
// =========================================================================
const PicturePerfectDisplayView: React.FC<QuestContextProps> = ({ room, lineupItem, questState }) => {
  const state = questState.data as unknown as PicturePerfectState;
  const allSets = useMemo(
    () => getAllPicturePerfectSets(room.customContent['picture-perfect']),
    [room.customContent]
  );

  const activeTeam = room.teams[state.activeTeamIndex] ?? room.teams[0];
  const commPlayer = room.players.find((p) => p.id === state.currentCommunicatorId);
  const activeSet = allSets.find((s) => s.id === state.currentSetId) ?? allSets[0];
  const teamMembers = activeTeam ? room.players.filter((p) => p.teamId === activeTeam.id) : [];
  const eligibleGuessers = teamMembers.filter((m) => m.id !== state.currentCommunicatorId);
  const submittedCount = eligibleGuessers.filter((g) => Boolean(state.currentGuesses[g.id])).length;
  const totalCycles = Math.max(1, Number(lineupItem.rounds || state.cyclesPerTeam || 2));

  // ANNOUNCE PHASE (Before round)
  if (questState.phase === 'announce') {
    return (
      <div className="max-w-5xl mx-auto w-full text-center space-y-6">
        <div className="sq-card p-8 bg-[#E6DBFA] space-y-3">
          <p className="font-mono font-bold text-sm uppercase tracking-widest text-[#282339]/70">
            Picture Perfect · Round {state.activeCycleIndex + 1} of {totalCycles}
          </p>
          <h2 className="text-4xl sm:text-6xl font-display font-extrabold">
            {activeTeam?.name}
          </h2>
          <p className="text-xl sm:text-2xl font-display font-bold text-[#7655B5]">
            Communicator: {commPlayer?.name ?? 'TBD'}
          </p>
        </div>

        <div className="grid sm:grid-cols-3 gap-4 text-left">
          <div className="sq-card-sm p-4 bg-white">
            <p className="font-display font-bold text-base">1. Face Away</p>
            <p className="text-xs text-[#282339]/75 mt-1">
              Communicator turns away from the big screen and describes their phone image verbally.
            </p>
          </div>
          <div className="sq-card-sm p-4 bg-white">
            <p className="font-display font-bold text-base">2. Pick Fast</p>
            <p className="text-xs text-[#282339]/75 mt-1">
              Guessers pick from four shuffled options on their phones — no peeking or talking!
            </p>
          </div>
          <div className="sq-card-sm p-4 bg-white">
            <p className="font-display font-bold text-base">3. Score Accuracy</p>
            <p className="text-xs text-[#282339]/75 mt-1">
              Each correct match boosts your team’s communication accuracy percentage.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // ACTIVE & REVEAL (Strict 16:9 single-screen 2x2 grid!)
  const latestRecord =
    questState.phase === 'reveal' && state.roundsCompleted.length > 0
      ? state.roundsCompleted[state.roundsCompleted.length - 1]
      : null;

  const isReveal = questState.phase === 'reveal';
  const totalEligible = latestRecord?.totalEligible ?? eligibleGuessers.length;
  const correctCount = latestRecord?.correctCount ?? 0;
  const roundAccuracy = totalEligible > 0 ? Math.round((correctCount / totalEligible) * 100) : 0;
  const isPerfect = isReveal && totalEligible > 0 && correctCount === totalEligible;
  const cumulative = activeTeam ? state.teamStats[activeTeam.id] : null;
  const cumulativeAcc =
    cumulative && cumulative.eligible > 0
      ? Math.round((cumulative.correct / cumulative.eligible) * 100)
      : 0;

  // Aggregate votes by imageId onto Common Display's FIXED A, B, C, D order
  const voteCountsById: Record<string, number> = {};
  const guessMap = latestRecord?.guesses ?? {};
  Object.values(guessMap).forEach((imgId) => {
    voteCountsById[imgId] = (voteCountsById[imgId] ?? 0) + 1;
  });

  return (
    <div className="w-full max-w-6xl mx-auto flex flex-col gap-3 h-[calc(100vh-140px)] max-h-[760px]">
      {/* Compact Top Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-2xl border-2 border-[#282339] bg-[#E6DBFA] shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <span
            className="w-9 h-9 rounded-lg border-2 border-[#282339] flex items-center justify-center font-bold shrink-0"
            style={{ backgroundColor: activeTeam?.color ?? '#FFFFFF' }}
          >
            {activeTeam?.symbol}
          </span>
          <div className="leading-tight min-w-0">
            <div className="font-display font-extrabold text-xl truncate">
              {activeTeam?.name} · Communicator: {commPlayer?.name ?? '—'}
            </div>
            <div className="text-xs font-bold text-[#282339]/70">
              Round {state.activeCycleIndex + 1}/{totalCycles}
              {isReveal
                ? ` · Round Accuracy: ${roundAccuracy}% (${correctCount}/${totalEligible}) · Team Total: ${cumulativeAcc}%`
                : ` · ${submittedCount}/${eligibleGuessers.length} Guessers Submitted`}
            </div>
          </div>
        </div>

        {isPerfect && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl border-2 border-[#282339] bg-[#D9ED9D] font-display font-extrabold text-sm sq-animate-pop shrink-0">
            <Sparkles className="w-4 h-4" /> Perfect Communication!
          </div>
        )}
      </div>

      {/* 2x2 Image Grid sized to fit remaining viewport height cleanly with ZERO scrolling */}
      <div className="flex-1 min-h-0 grid grid-cols-2 grid-rows-2 gap-3">
        {state.currentDisplayOrder.map((optId, idx) => {
          const opt = activeSet?.options.find((o) => o.id === optId);
          if (!opt) return null;
          const isCorrectOption = isReveal && opt.id === (latestRecord?.targetImageId ?? state.currentTargetImageId);
          const count = voteCountsById[opt.id] ?? 0;

          return (
            <div
              key={opt.id}
              className={`min-h-0 flex flex-col rounded-2xl border-3 p-2 bg-white transition-all ${
                isCorrectOption
                  ? 'border-[#282339] bg-[#D9ED9D] shadow-[5px_5px_0px_#282339] scale-[1.01]'
                  : 'border-[#282339]'
              }`}
            >
              <div className="flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden rounded-xl bg-white">
                <ChallengeImage
                  option={opt}
                  alt={`Option ${OPTION_LETTERS[idx]}`}
                  className="max-h-full max-w-full h-full w-auto object-contain"
                />
              </div>
              <div className="flex items-center justify-between gap-2 pt-1.5 px-1 shrink-0">
                <span className="font-mono font-extrabold text-lg leading-none">
                  {OPTION_LETTERS[idx]}
                </span>
                {isReveal && (
                  <div className="flex items-center gap-2 text-xs font-bold tabular-nums">
                    {isCorrectOption && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-[#282339]">
                        <Check className="w-3.5 h-3.5" /> Match
                      </span>
                    )}
                    <span>{count} {count === 1 ? 'pick' : 'picks'}</span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// =========================================================================
// QUEST MODULE REGISTRATION
// =========================================================================
export const picturePerfectModule: QuestModule = {
  id: 'picture-perfect',
  name: 'Picture Perfect',
  shortTagline: 'Describe it clearly. Spot the exact match.',
  description:
    'One Communicator describes a secret image while teammates choose from four look-alike options shuffled independently on every phone.',
  instructions: [
    'Each round, one teammate is randomly chosen as the Communicator and faces away from the big screen.',
    'The Communicator sees only their secret image and has 20 seconds to describe it verbally.',
    'Guessers listen and independently pick the matching image from four shuffled options (A–D).',
    'Teams are ranked by communication accuracy percentage, with fastest total time breaking ties.',
  ],
  categories: ['Communication', 'Teamwork', 'Entertainment'],
  skillsUnlocked:
    'Effective communication is not just about what we say. It is about what others understand.',
  estimatedDurationMin: 10,
  minParticipants: 3,
  maxParticipants: 120,
  teamSizeRequirement: 'Minimum 3 players per team (1 Communicator + at least 2 Guessers). Percentage-based fairness.',
  visualIdentity: {
    pastelBg: '#E6DBFA',
    accentColor: '#7655B5',
    borderColor: '#282339',
    iconName: 'Camera',
    badgeLabel: 'Quest 04',
  },
  defaultEnabled: true,
  defaultRounds: 2,
  defaultConfig: {
    timeLimits: { round: 20 },
    difficulty: 'all',
  },
  defaultScoringWeights: { accuracy: 1, completionTime: 1 },
  phases: [
    { id: 'announce', label: 'Announce Team' },
    { id: 'active', label: 'Live Round' },
    { id: 'reveal', label: 'Answer Reveal' },
  ],
  createInitialState: (room, item) => {
    const allSets = getAllPicturePerfectSets(room.customContent['picture-perfect']);
    const difficulty = (item.config.difficulty as PicturePerfectDifficulty | 'all') ?? 'all';
    const roundTimeSec = Number(item.config.timeLimits?.round ?? 20);
    const cyclesPerTeam = Math.max(1, Number(item.rounds || 2));
    const firstTeam = room.teams[0];
    const teamStats: PicturePerfectState['teamStats'] = {};
    const communicatorHistoryByTeam: Record<string, string[]> = {};
    for (const t of room.teams) {
      teamStats[t.id] = { correct: 0, eligible: 0, totalDurationMs: 0, roundsPlayed: 0 };
      communicatorHistoryByTeam[t.id] = [];
    }

    const setup = firstTeam
      ? buildRoundSetup(room, allSets, difficulty, firstTeam.id, 0, 0, [], communicatorHistoryByTeam)
      : null;

    return {
      cyclesPerTeam,
      roundTimeSec,
      difficulty,
      activeCycleIndex: 0,
      activeTeamIndex: 0,
      currentCommunicatorId: setup?.commId ?? null,
      currentSetId: setup?.set.id ?? allSets[0]?.id ?? null,
      currentTargetImageId: setup?.targetImageId ?? null,
      currentDisplayOrder: setup?.displayOrder ?? [],
      currentGuesses: {},
      roundStartedAt: null,
      roundEnded: false,
      usedSetIds: [],
      communicatorHistoryByTeam,
      roundsCompleted: [],
      teamStats,
    };
  },
  HostView: PicturePerfectHostView,
  PlayerView: PicturePerfectPlayerView,
  DisplayView: PicturePerfectDisplayView,
};
