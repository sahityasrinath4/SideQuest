import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Bell,
  Check,
  Clock,
  DoorOpen,
  Eye,
  KeyRound,
  Lightbulb,
  Lock,
  LockOpen,
  Pause,
  Play,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Unlock,
  Users,
} from 'lucide-react';
import {
  buildTeamLock2Challenges,
  DEFAULT_LAST_BELL_PACKS,
  distributeItemsDynamically,
  isChallengeAnswerCorrect,
  type LastBellDoorId,
  type LastBellEvidenceReliability,
  type LastBellMiniChallenge,
  type LastBellPuzzlePack,
  type LastBellVisualSpec,
} from '../../data/lastBellContent';
import { getActiveEventWords } from '../../data/wordFolders';
import { formatElapsed } from '../../components/SharedUI';
import { computeCompetitionRanks } from '../../engine/scoring';
import type { QuestContextProps, QuestModule, RoomState } from '../../engine/types';
import { sound } from '../../engine/sound';

export interface LastBellAuditEntry {
  at: number;
  actor: string;
  message: string;
}

export interface LastBellTeamProgress {
  teamId: string;
  currentLock: 1 | 2 | 3;
  completedLocks: number; // 0..3
  escaped: boolean;
  escapedAt: number | null;
  completionMs: number | null;
  lastProgressAt: number | null;
  lock1ClueAssignments: Record<string, string[]>;
  lock1Submissions: string[];
  lock1SolvedAt: number | null;
  lock2Challenges?: LastBellMiniChallenge[];
  lock2Code?: string;
  lock2SolvedChallengeIds: string[];
  lock2Viewing: Record<string, string>; // playerId -> challengeId
  lock2Submissions: string[];
  lock2SolvedAt: number | null;
  lock3EvidenceAssignments: Record<string, string[]>;
  lock3Votes: Record<string, LastBellDoorId>;
  lock3History: Array<{ door: LastBellDoorId; correct: boolean; at: number }>;
  hintUsed: boolean;
  hintUsedBy: string | null;
  hintUsedAt: number | null;
  hintLock: 1 | 2 | 3 | null;
  hintText: string | null;
  cooldownUntil: number | null;
  cooldownPausedRemainingMs: number | null;
  cooldownReason: string | null;
  recentUnlockAt: number | null;
  auditLog: LastBellAuditEntry[];
}

export interface LastBellState {
  packId: string;
  durationSec: number;
  hintsEnabled: boolean;
  hintCooldownSec: number;
  retryCooldownSec: number;
  wrongDoorPenaltySec: number;
  startedAt: number;
  totalPausedMs: number;
  firstEscapedTeamId: string | null;
  firstEscapedAt: number | null;
  teamProgress: Record<string, LastBellTeamProgress>;
}

export const LAST_BELL_SKILLS = ['Collaboration', 'Delegation', 'Critical Thinking'] as const;

export function getAllLastBellPacks(customContent: unknown): LastBellPuzzlePack[] {
  const custom = Array.isArray((customContent as { packs?: LastBellPuzzlePack[] })?.packs)
    ? ((customContent as { packs: LastBellPuzzlePack[] }).packs)
    : [];
  return [...DEFAULT_LAST_BELL_PACKS, ...custom];
}

function getPack(room: RoomState, packId: string): LastBellPuzzlePack {
  const all = getAllLastBellPacks(room.customContent['the-last-bell']);
  return all.find((p) => p.id === packId) ?? all[0] ?? DEFAULT_LAST_BELL_PACKS[0];
}

function getTeamActiveElapsedMs(state: LastBellState, now = Date.now()): number {
  return Math.max(0, now - state.startedAt - (state.totalPausedMs || 0));
}

function getCooldownRemainingMs(prog: LastBellTeamProgress, timerPaused: boolean, now = Date.now()): number {
  if (timerPaused) {
    return Math.max(0, prog.cooldownPausedRemainingMs ?? (prog.cooldownUntil ? prog.cooldownUntil - now : 0));
  }
  return prog.cooldownUntil ? Math.max(0, prog.cooldownUntil - now) : 0;
}

export function computeLastBellResults(state: LastBellState, room: RoomState) {
  const pack = getPack(room, state.packId);
  return computeCompetitionRanks(
    room.teams.map((team) => {
      const p = state.teamProgress[team.id];
      const escaped = Boolean(p?.escaped);
      const completedLocks = p?.completedLocks ?? 0;
      const miniDone = p?.lock2SolvedChallengeIds?.length ?? 0;
      const miniTotal = p?.lock2Challenges?.length ?? pack.lock2.challenges.length;

      // Escaped teams always outrank unfinished teams (4000 base),
      // then unfinished rank by locks completed (x100) + Lock 2 mini-challenges solved (x10).
      const rawScore = escaped ? 4000 : completedLocks * 100 + miniDone * 10;
      const tieBreakerMs = escaped
        ? (p?.completionMs ?? null)
        : (p?.lastProgressAt ?? null);

      const rawLabel = escaped
        ? `ESCAPED — ${formatElapsed(p?.completionMs ?? null)}`
        : `${completedLocks}/3 locks · ${miniDone}/${miniTotal} puzzles`;

      return {
        teamId: team.id,
        rawScore,
        rawLabel,
        tieBreakerMs,
        breakdown: {
          Status: escaped ? 'Escaped' : `Lock ${p?.currentLock ?? 1}`,
          Locks: `${completedLocks}/3`,
          'Lock 2 Puzzles': `${miniDone}/${miniTotal}`,
          Time: escaped ? formatElapsed(p?.completionMs ?? null) : '—',
          Hint: p?.hintUsed ? 'Used' : 'Unused',
        },
      };
    })
  );
}

/**
 * Crisp inline SVG visual pattern helper for Lock 2 visual challenges.
 * Zero runtime AI or external network dependencies.
 */
const VisualPuzzleGraphic: React.FC<{ spec: LastBellVisualSpec }> = ({ spec }) => {
  if (spec.kind === 'squares-sequence') {
    return (
      <div className="flex flex-wrap items-center justify-center gap-3 p-3 rounded-xl bg-white border-2 border-[#282339]">
        {[1, 2, 3].map((n) => (
          <div key={n} className="flex flex-col items-center gap-1">
            <div
              className="grid gap-0.5 p-1 bg-[#F3F1F7] rounded border border-[#282339]"
              style={{ gridTemplateColumns: `repeat(${n}, 14px)` }}
            >
              {Array.from({ length: n * n }).map((_, i) => (
                <div key={i} className="w-3.5 h-3.5 rounded-[2px] bg-[#7655B5]" />
              ))}
            </div>
            <span className="font-mono text-[11px] font-bold">{n * n}</span>
          </div>
        ))}
        <div className="flex flex-col items-center gap-1">
          <div className="w-16 h-16 rounded border-2 border-dashed border-[#7655B5] flex items-center justify-center font-display font-extrabold text-2xl text-[#7655B5]">
            ?
          </div>
          <span className="font-mono text-[11px] font-bold">4×4</span>
        </div>
      </div>
    );
  }

  if (spec.kind === 'polygon-sides') {
    return (
      <div className="flex flex-wrap items-center justify-center gap-3 p-3 rounded-xl bg-white border-2 border-[#282339]">
        <svg width="52" height="52" viewBox="0 0 60 60" aria-label="Triangle">
          <polygon points="30,6 54,50 6,50" fill="#D9ED9D" stroke="#282339" strokeWidth="3.5" />
        </svg>
        <svg width="52" height="52" viewBox="0 0 60 60" aria-label="Square">
          <rect x="8" y="8" width="44" height="44" fill="#DCEAF9" stroke="#282339" strokeWidth="3.5" />
        </svg>
        <svg width="52" height="52" viewBox="0 0 60 60" aria-label="Pentagon">
          <polygon points="30,6 54,23 45,52 15,52 6,23" fill="#FAF0B8" stroke="#282339" strokeWidth="3.5" />
        </svg>
        <div className="w-12 h-12 rounded border-2 border-dashed border-[#7655B5] flex items-center justify-center font-display font-extrabold text-xl text-[#7655B5]">
          ?
        </div>
      </div>
    );
  }

  if (spec.kind === 'dot-grid') {
    return (
      <div className="flex flex-col items-center gap-2 p-3 rounded-xl bg-white border-2 border-[#282339]">
        <div className="grid grid-cols-4 gap-2.5">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="w-5 h-5 rounded-full bg-[#7655B5] border-2 border-[#282339]" />
          ))}
        </div>
        <span className="text-[11px] font-mono text-[#282339]/70">{spec.caption}</span>
      </div>
    );
  }

  if (spec.kind === 'wedge-sequence') {
    const renderDial = (filled: number) => (
      <svg key={filled} width="54" height="54" viewBox="0 0 60 60" aria-label={`${filled} wedges`}>
        <circle cx="30" cy="30" r="24" fill="#F3F1F7" stroke="#282339" strokeWidth="3" />
        {Array.from({ length: 8 }).map((_, i) => {
          const a1 = ((i * 45 - 90) * Math.PI) / 180;
          const a2 = (((i + 1) * 45 - 90) * Math.PI) / 180;
          const x1 = 30 + 24 * Math.cos(a1);
          const y1 = 30 + 24 * Math.sin(a1);
          const x2 = 30 + 24 * Math.cos(a2);
          const y2 = 30 + 24 * Math.sin(a2);
          return (
            <path
              key={i}
              d={`M30,30 L${x1},${y1} A24,24 0 0,1 ${x2},${y2} Z`}
              fill={i < filled ? '#7655B5' : 'transparent'}
              stroke="#282339"
              strokeWidth="1.5"
            />
          );
        })}
      </svg>
    );
    return (
      <div className="flex flex-wrap items-center justify-center gap-3 p-3 rounded-xl bg-white border-2 border-[#282339]">
        {[2, 4, 6].map((n) => renderDial(n))}
        <div className="w-12 h-12 rounded-full border-2 border-dashed border-[#7655B5] flex items-center justify-center font-display font-extrabold text-xl text-[#7655B5]">
          ?
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-2 p-3 rounded-xl bg-white border-2 border-[#282339]">
      {[1, 2, 3, 4].map((row) => (
        <div key={row} className="flex items-center gap-2">
          {Array.from({ length: row }).map((_, i) => (
            <div key={i} className="w-4 h-4 rounded-full bg-[#D9ED9D] border-2 border-[#282339]" />
          ))}
        </div>
      ))}
      <span className="text-[11px] font-mono text-[#282339]/70">{spec.caption}</span>
    </div>
  );
};

const RELIABILITY_STYLES: Record<LastBellEvidenceReliability, { label: string; cls: string }> = {
  verified: { label: 'Verified', cls: 'bg-[#D9ED9D] text-[#282339]' },
  outdated: { label: 'Outdated', cls: 'bg-[#FAF0B8] text-[#282339]' },
  unverified: { label: 'Unverified', cls: 'bg-[#F8DCD6] text-[#282339]' },
  opinion: { label: 'Opinion', cls: 'bg-[#E6DBFA] text-[#282339]' },
  irrelevant: { label: 'Note', cls: 'bg-[#F3F1F7] text-[#282339]/80' },
};

const CHALLENGE_LABELS = {
  logic: 'Logical Reasoning',
  visual: 'Visual Pattern',
  word: 'Word Puzzle',
  numerical: 'Numerical',
} as const;

// Reassigns clues/evidence from disconnected players to currently connected teammates
// so a team is never stuck without essential information.
export function reassignDisconnectedClues(
  state: LastBellState,
  room: RoomState,
  teamId: string
): LastBellState {
  const prog = state.teamProgress[teamId];
  if (!prog) return state;
  const pack = getPack(room, state.packId);
  const connected = room.players.filter((p) => p.teamId === teamId && p.connected);
  const allMembers = room.players.filter((p) => p.teamId === teamId);
  const targets = connected.length > 0 ? connected : allMembers;
  if (targets.length === 0) return state;

  const targetIds = targets.map((m) => m.id);
  const nextL1 = distributeItemsDynamically(pack.lock1.clues, targetIds, 0);
  const nextL3 = distributeItemsDynamically(pack.lock3.evidence, targetIds, 0);
  const nextAudit: LastBellAuditEntry[] = [
    ...prog.auditLog,
    { at: Date.now(), actor: 'Host', message: `Redistributed clues & evidence across ${targets.length} active players.` },
  ];

  return {
    ...state,
    teamProgress: {
      ...state.teamProgress,
      [teamId]: {
        ...prog,
        lock1ClueAssignments: nextL1,
        lock3EvidenceAssignments: nextL3,
        auditLog: nextAudit,
      },
    },
  };
}

export function manuallyUnlockTeamLock(
  state: LastBellState,
  room: RoomState,
  teamId: string
): LastBellState {
  const prog = state.teamProgress[teamId];
  if (!prog || prog.escaped) return state;
  const now = Date.now();
  const elapsed = getTeamActiveElapsedMs(state, now);
  const pack = getPack(room, state.packId);

  if (prog.currentLock === 1) {
    return {
      ...state,
      teamProgress: {
        ...state.teamProgress,
        [teamId]: {
          ...prog,
          currentLock: 2,
          completedLocks: Math.max(prog.completedLocks, 1),
          lock1SolvedAt: elapsed,
          lastProgressAt: elapsed,
          cooldownUntil: null,
          cooldownPausedRemainingMs: null,
          cooldownReason: null,
          recentUnlockAt: now,
          auditLog: [
            ...prog.auditLog,
            { at: now, actor: 'Host', message: 'Manually unlocked Lock 1 (The Missing Pieces).' },
          ],
        },
      },
    };
  }

  if (prog.currentLock === 2) {
    return {
      ...state,
      teamProgress: {
        ...state.teamProgress,
        [teamId]: {
          ...prog,
          currentLock: 3,
          completedLocks: Math.max(prog.completedLocks, 2),
          lock2SolvedChallengeIds: (prog.lock2Challenges ?? pack.lock2.challenges).map((c) => c.id),
          lock2SolvedAt: elapsed,
          lastProgressAt: elapsed,
          cooldownUntil: null,
          cooldownPausedRemainingMs: null,
          cooldownReason: null,
          recentUnlockAt: now,
          auditLog: [
            ...prog.auditLog,
            { at: now, actor: 'Host', message: 'Manually unlocked Lock 2 (Divide and Conquer).' },
          ],
        },
      },
    };
  }

  // Unlocking Lock 3 marks team Escaped
  const firstEscapedTeamId = state.firstEscapedTeamId ?? teamId;
  const firstEscapedAt = state.firstEscapedAt ?? now;
  return {
    ...state,
    firstEscapedTeamId,
    firstEscapedAt,
    teamProgress: {
      ...state.teamProgress,
      [teamId]: {
        ...prog,
        completedLocks: 3,
        escaped: true,
        escapedAt: now,
        completionMs: elapsed,
        lastProgressAt: elapsed,
        cooldownUntil: null,
        cooldownPausedRemainingMs: null,
        cooldownReason: null,
        recentUnlockAt: now,
        auditLog: [
          ...prog.auditLog,
          { at: now, actor: 'Host', message: `Manually unlocked Lock 3 — marked Escaped (${formatElapsed(elapsed)}).` },
        ],
      },
    },
  };
}

// =========================================================================
// HOST VIEW
// =========================================================================
const LastBellHostView: React.FC<QuestContextProps> = ({
  room,
  questState,
  updateQuestData,
  pauseOrResumeTimer,
  completeQuest,
}) => {
  const state = questState.data as unknown as LastBellState;
  const pack = getPack(room, state.packId);
  const allPacks = useMemo(() => getAllLastBellPacks(room.customContent['the-last-bell']), [room.customContent]);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const ranked = computeLastBellResults(state, room);
  const escapedCount = room.teams.filter((t) => state.teamProgress[t.id]?.escaped).length;

  return (
    <div className="space-y-5">
      <div className="sq-card p-5 bg-[#D9ED9D]/45 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#7655B5]">
              Grand Finale · Escape Room Monitor
            </p>
            <h2 className="font-display font-extrabold text-2xl">
              {pack.title} <span className="text-sm font-mono font-bold text-[#282339]/70">({escapedCount}/{room.teams.length} escaped)</span>
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={pauseOrResumeTimer}
              className="sq-btn bg-[#FAF0B8] px-3 py-2 text-xs"
            >
              {questState.timer.paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              {questState.timer.paused ? 'Resume All Timers' : 'Pause All Timers'}
            </button>
            <button
              type="button"
              onClick={() => {
                completeQuest(computeLastBellResults(state, room));
                sound.fanfare();
              }}
              className="sq-btn bg-[#7655B5] text-white px-4 py-2 text-xs"
            >
              <Award className="w-4 h-4" /> End Quest & Reveal Results
            </button>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs font-mono">
          <div className="p-2.5 rounded-lg bg-white border-2 border-[#282339]">
            <span className="text-[#282339]/60">Lock 1 Retry:</span> <strong>{state.retryCooldownSec}s</strong>
          </div>
          <div className="p-2.5 rounded-lg bg-white border-2 border-[#282339]">
            <span className="text-[#282339]/60">Hint Card:</span>{' '}
            <strong>{state.hintsEnabled ? `Enabled (${state.hintCooldownSec}s cooldown)` : 'Disabled'}</strong>
          </div>
          <div className="p-2.5 rounded-lg bg-white border-2 border-[#282339]">
            <span className="text-[#282339]/60">Wrong Door Penalty:</span> <strong>{state.wrongDoorPenaltySec}s</strong>
          </div>
          <div className="p-2.5 rounded-lg bg-white border-2 border-[#282339]">
            <span className="text-[#282339]/60">Active Packs:</span> <strong>{allPacks.length} available</strong>
          </div>
        </div>
      </div>

      {/* Per-team live monitor */}
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {ranked.map((r) => {
          const team = room.teams.find((t) => t.id === r.teamId);
          const prog = state.teamProgress[r.teamId];
          if (!team || !prog) return null;
          const members = room.players.filter((p) => p.teamId === team.id);
          const disconnectedCount = members.filter((m) => !m.connected).length;
          const cdMs = getCooldownRemainingMs(prog, questState.timer.paused, now);
          const votesSummary = Object.values(prog.lock3Votes).reduce<Record<string, number>>((acc, d) => {
            acc[d] = (acc[d] ?? 0) + 1;
            return acc;
          }, {});

          return (
            <div key={team.id} className="sq-card p-4 bg-white space-y-3 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-8 h-8 rounded-lg border-2 border-[#282339] flex items-center justify-center font-bold shrink-0"
                    style={{ backgroundColor: team.color }}
                  >
                    {team.symbol}
                  </span>
                  <div className="min-w-0">
                    <div className="font-display font-extrabold text-base truncate">
                      #{r.rank} {team.name}
                    </div>
                    <div className="font-mono text-[11px] text-[#282339]/70">
                      {members.length} players {disconnectedCount > 0 ? `· ${disconnectedCount} offline` : ''}
                    </div>
                  </div>
                </div>
                <span
                  className={`font-mono font-bold px-2 py-0.5 rounded border border-[#282339] ${
                    prog.escaped ? 'bg-[#D9ED9D]' : 'bg-[#F3F1F7]'
                  }`}
                >
                  {prog.escaped ? `ESCAPED ${formatElapsed(prog.completionMs)}` : `Lock ${prog.currentLock}`}
                </span>
              </div>

              {/* Three Locks Strip */}
              <div className="grid grid-cols-3 gap-1.5">
                {[1, 2, 3].map((lockNum) => {
                  const unlocked = prog.completedLocks >= lockNum;
                  return (
                    <div
                      key={lockNum}
                      className={`p-1.5 rounded-lg border-2 border-[#282339] flex items-center justify-center gap-1 font-bold ${
                        unlocked ? 'bg-[#D9ED9D]' : prog.currentLock === lockNum && !prog.escaped ? 'bg-[#FAF0B8]' : 'bg-[#F3F1F7]'
                      }`}
                    >
                      {unlocked ? <LockOpen className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                      L{lockNum}
                    </div>
                  );
                })}
              </div>

              {/* Lock Progress Details */}
              <div className="space-y-1 text-[11px] bg-[#F3F1F7] p-2.5 rounded-lg border border-[#282339]/20">
                <div>
                  <strong>Lock 1 codes tried:</strong>{' '}
                  {prog.lock1Submissions.length > 0 ? prog.lock1Submissions.join(', ') : 'None yet'}
                </div>
                <div>
                  <strong>Lock 2 solved:</strong> {prog.lock2SolvedChallengeIds.length}/{(prog.lock2Challenges ?? pack.lock2.challenges).length} puzzles ({members.length} players)
                  {prog.lock2Submissions.length > 0 && ` · Tried: ${prog.lock2Submissions.join(', ')}`}
                </div>
                <div>
                  <strong>Lock 3 votes:</strong>{' '}
                  {Object.keys(votesSummary).length > 0
                    ? Object.entries(votesSummary).map(([d, c]) => `Door ${d}: ${c}`).join(' · ')
                    : 'No votes yet'}
                </div>
                <div>
                  <strong>Hint:</strong> {prog.hintUsed ? `Used on Lock ${prog.hintLock}` : 'Available'}
                  {cdMs > 0 && (
                    <span className="ml-2 text-[#B42318] font-bold">
                      Cooldown {Math.ceil(cdMs / 1000)}s ({prog.cooldownReason})
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => updateQuestData((prev) => reassignDisconnectedClues(prev as unknown as LastBellState, room, team.id) as unknown as Record<string, unknown>)}
                  className="sq-btn bg-white px-2.5 py-1 text-[11px]"
                >
                  <RefreshCw className="w-3 h-3" /> Reassign Clues
                </button>
                {!prog.escaped && (
                  <button
                    type="button"
                    onClick={() => updateQuestData((prev) => manuallyUnlockTeamLock(prev as unknown as LastBellState, room, team.id) as unknown as Record<string, unknown>)}
                    className="sq-btn bg-[#FAF0B8] px-2.5 py-1 text-[11px]"
                  >
                    <Unlock className="w-3 h-3" /> Unlock Lock {prog.currentLock}
                  </button>
                )}
              </div>

              {prog.auditLog.length > 0 && (
                <details className="text-[11px]">
                  <summary className="cursor-pointer font-bold text-[#7655B5]">
                    Audit history ({prog.auditLog.length})
                  </summary>
                  <ul className="mt-1 space-y-0.5 pl-3 list-disc text-[#282339]/75">
                    {prog.auditLog.slice(-5).map((entry, idx) => (
                      <li key={`${entry.at}-${idx}`}>
                        <strong>{entry.actor}:</strong> {entry.message}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          );
        })}
      </div>

      {/* Host Eyes Only Answer Key */}
      <details className="sq-card p-4 bg-[#FAF0B8]/35 text-xs">
        <summary className="cursor-pointer font-display font-extrabold text-sm flex items-center gap-2">
          <Eye className="w-4 h-4 text-[#7655B5]" /> Host Eyes Only: Preview All Clues, Solutions & Hints ({pack.title})
        </summary>
        <div className="mt-3 grid lg:grid-cols-3 gap-4">
          <div className="space-y-2 bg-white p-3 rounded-xl border border-[#282339]/25">
            <div className="font-display font-extrabold text-sm">
              Lock 1 · Code: <span className="font-mono text-[#7655B5]">{pack.lock1.code}</span>
            </div>
            <ul className="list-disc pl-4 space-y-1">
              {pack.lock1.clues.map((c, i) => (
                <li key={c.id}><strong>#{i + 1}:</strong> {c.text}</li>
              ))}
            </ul>
            <p className="text-[#7655B5] font-bold pt-1">Hint: {pack.lock1.hint}</p>
          </div>

          <div className="space-y-2 bg-white p-3 rounded-xl border border-[#282339]/25">
            <div className="font-display font-extrabold text-sm">
              Lock 2 · Base Pack Code: <span className="font-mono text-[#7655B5]">{pack.lock2.code}</span>
            </div>
            <p className="text-[11px] text-[#282339]/70">
              Each team automatically receives <strong>1 puzzle per player</strong> (starting with the pack’s 4 core puzzles below + harder extras / active custom words).
            </p>
            <ul className="space-y-1.5">
              {pack.lock2.challenges.map((ch, i) => (
                <li key={ch.id} className="p-2 rounded bg-[#F3F1F7]">
                  <div className="font-bold">{i + 1}. {ch.title} → Digit <span className="font-mono text-[#7655B5]">{ch.rewardDigit}</span></div>
                  <div className="text-[#282339]/75">{ch.prompt}</div>
                  <div className="font-mono font-bold">Answer: {ch.answer}</div>
                </li>
              ))}
            </ul>
            <p className="text-[#7655B5] font-bold pt-1">Hint: {pack.lock2.hint}</p>
          </div>

          <div className="space-y-2 bg-white p-3 rounded-xl border border-[#282339]/25">
            <div className="font-display font-extrabold text-sm">
              Lock 3 · Exit: <span className="font-mono text-[#7655B5]">Door {pack.lock3.correctDoor}</span>
            </div>
            <ul className="space-y-1.5">
              {pack.lock3.evidence.map((ev) => (
                <li key={ev.id}>
                  <strong>[{ev.sourceType.toUpperCase()} · {ev.timestamp}]</strong> {ev.text}
                </li>
              ))}
            </ul>
            <p className="font-bold text-[#282339] pt-1">{pack.lock3.explanation}</p>
            <p className="text-[#7655B5] font-bold">Hint: {pack.lock3.hint}</p>
          </div>
        </div>
      </details>
    </div>
  );
};

// =========================================================================
// PLAYER VIEW
// =========================================================================
const LastBellPlayerView: React.FC<QuestContextProps> = ({
  room,
  questState,
  currentPlayer,
  updateQuestData,
}) => {
  const state = questState.data as unknown as LastBellState;
  const pack = getPack(room, state.packId);
  const team = currentPlayer?.teamId ? room.teams.find((t) => t.id === currentPlayer.teamId) : null;
  const prog = team ? state.teamProgress[team.id] : null;

  const teamChallenges = prog?.lock2Challenges ?? pack.lock2.challenges;
  const teamLock2Code = prog?.lock2Code ?? pack.lock2.code;

  const [codeInput, setCodeInput] = useState('');
  const [confirmCode, setConfirmCode] = useState(false);
  const [activeStationId, setActiveStationId] = useState<string>(teamChallenges[0]?.id ?? pack.lock2.challenges[0].id);
  const [stationAnswer, setStationAnswer] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [confirmHint, setConfirmHint] = useState(false);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  // Track which Lock 2 station this player is viewing (non-exclusive, collaborative)
  useEffect(() => {
    if (!team || !currentPlayer || !prog || prog.currentLock !== 2 || prog.escaped) return;
    if (prog.lock2Viewing[currentPlayer.id] === activeStationId) return;
    updateQuestData((prev) => {
      const s = prev as unknown as LastBellState;
      const tp = s.teamProgress[team.id];
      if (!tp || tp.lock2Viewing[currentPlayer.id] === activeStationId) return prev;
      return {
        ...s,
        teamProgress: {
          ...s.teamProgress,
          [team.id]: {
            ...tp,
            lock2Viewing: { ...tp.lock2Viewing, [currentPlayer.id]: activeStationId },
          },
        },
      };
    });
  }, [activeStationId, currentPlayer, prog?.currentLock, prog?.escaped, team?.id]);

  // Clear local confirmation/input when advancing locks
  useEffect(() => {
    setCodeInput('');
    setConfirmCode(false);
    setFeedback(null);
  }, [prog?.currentLock]);

  if (!currentPlayer || !team || !prog) {
    return (
      <div className="sq-card p-6 text-center space-y-2 bg-white">
        <p className="font-display font-bold text-lg">Waiting for team assignment…</p>
        <p className="text-xs text-[#282339]/70">The host will assign you to a team shortly.</p>
      </div>
    );
  }

  const cdMs = getCooldownRemainingMs(prog, questState.timer.paused, now);
  const inCooldown = cdMs > 0;
  const cdSec = Math.ceil(cdMs / 1000);
  const activeMembers = room.players.filter((p) => p.teamId === team.id && p.connected);
  const totalTeamMembers = room.players.filter((p) => p.teamId === team.id);
  const votingPool = activeMembers.length > 0 ? activeMembers : totalTeamMembers;
  const majorityNeeded = Math.floor(votingPool.length / 2) + 1;

  // Escaped celebration screen
  if (prog.escaped) {
    return (
      <div className="sq-card p-6 bg-[#D9ED9D] text-center space-y-4 sq-animate-pop">
        <div className="w-16 h-16 mx-auto rounded-2xl border-2 border-[#282339] bg-white flex items-center justify-center">
          <DoorOpen className="w-9 h-9 text-[#7655B5]" />
        </div>
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-widest text-[#7655B5]">
            {team.name}
          </p>
          <h2 className="font-display font-extrabold text-3xl">ESCAPED!</h2>
          <p className="font-mono font-extrabold text-2xl text-[#282339] tabular-nums">
            {formatElapsed(prog.completionMs)}
          </p>
        </div>
        <p className="text-sm font-medium text-[#282339]/80">
          {pack.lock3.explanation}
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-1">
          {LAST_BELL_SKILLS.map((sk) => (
            <span key={sk} className="px-3 py-1 rounded-lg border-2 border-[#282339] bg-white text-xs font-bold">
              {sk}
            </span>
          ))}
        </div>
      </div>
    );
  }

  const handleRequestHint = () => {
    if (!state.hintsEnabled || prog.hintUsed) return;
    const lockNum = prog.currentLock;
    const hintText =
      lockNum === 1 ? pack.lock1.hint : lockNum === 2 ? pack.lock2.hint : pack.lock3.hint;
    const nowTs = Date.now();
    updateQuestData((prev) => {
      const s = prev as unknown as LastBellState;
      const tp = s.teamProgress[team.id];
      // Atomic guard: prevent simultaneous consumption by two teammates
      if (!tp || tp.hintUsed) return prev;
      return {
        ...s,
        teamProgress: {
          ...s.teamProgress,
          [team.id]: {
            ...tp,
            hintUsed: true,
            hintUsedBy: currentPlayer.name,
            hintUsedAt: nowTs,
            hintLock: lockNum,
            hintText,
            cooldownUntil: s.hintCooldownSec > 0 ? nowTs + s.hintCooldownSec * 1000 : null,
            cooldownPausedRemainingMs: questState.timer.paused && s.hintCooldownSec > 0 ? s.hintCooldownSec * 1000 : null,
            cooldownReason: s.hintCooldownSec > 0 ? 'Hint cooldown' : null,
            auditLog: [
              ...tp.auditLog,
              { at: nowTs, actor: currentPlayer.name, message: `Used team Hint Card on Lock ${lockNum}.` },
            ],
          },
        },
      };
    });
    setConfirmHint(false);
    sound.tap();
  };

  const submitLock1Code = () => {
    if (inCooldown || codeInput.trim().length !== 4) return;
    const clean = codeInput.trim();
    const nowTs = Date.now();
    if (clean === pack.lock1.code) {
      updateQuestData((prev) => {
        const s = prev as unknown as LastBellState;
        const tp = s.teamProgress[team.id];
        if (!tp || tp.currentLock !== 1) return prev;
        const elapsed = getTeamActiveElapsedMs(s, nowTs);
        return {
          ...s,
          teamProgress: {
            ...s.teamProgress,
            [team.id]: {
              ...tp,
              currentLock: 2,
              completedLocks: 1,
              lock1SolvedAt: elapsed,
              lastProgressAt: elapsed,
              lock1Submissions: [...tp.lock1Submissions, `${clean} ✓`],
              cooldownUntil: null,
              cooldownPausedRemainingMs: null,
              cooldownReason: null,
              recentUnlockAt: nowTs,
              auditLog: [
                ...tp.auditLog,
                { at: nowTs, actor: currentPlayer.name, message: `Cracked Lock 1 with code ${clean}.` },
              ],
            },
          },
        };
      });
      setFeedback({ tone: 'ok', text: 'Lock 1 opened! Subquest 2 is now unlocked for your team.' });
      sound.success();
    } else {
      updateQuestData((prev) => {
        const s = prev as unknown as LastBellState;
        const tp = s.teamProgress[team.id];
        if (!tp || tp.currentLock !== 1) return prev;
        return {
          ...s,
          teamProgress: {
            ...s.teamProgress,
            [team.id]: {
              ...tp,
              lock1Submissions: [...tp.lock1Submissions, `${clean} ✗`],
              cooldownUntil: s.retryCooldownSec > 0 ? nowTs + s.retryCooldownSec * 1000 : null,
              cooldownPausedRemainingMs: questState.timer.paused && s.retryCooldownSec > 0 ? s.retryCooldownSec * 1000 : null,
              cooldownReason: 'Retry cooldown',
            },
          },
        };
      });
      setConfirmCode(false);
      setCodeInput('');
      setFeedback({ tone: 'err', text: `Incorrect code (${clean}). Wait ${state.retryCooldownSec}s and re-check everyone’s clues.` });
    }
  };

  const submitMiniChallenge = (challengeId: string) => {
    const ch = teamChallenges.find((c) => c.id === challengeId);
    if (!ch || !stationAnswer.trim()) return;
    if (prog.lock2SolvedChallengeIds.includes(challengeId)) return;

    if (isChallengeAnswerCorrect(ch, stationAnswer)) {
      const nowTs = Date.now();
      updateQuestData((prev) => {
        const s = prev as unknown as LastBellState;
        const tp = s.teamProgress[team.id];
        if (!tp || tp.lock2SolvedChallengeIds.includes(challengeId)) return prev;
        const elapsed = getTeamActiveElapsedMs(s, nowTs);
        return {
          ...s,
          teamProgress: {
            ...s.teamProgress,
            [team.id]: {
              ...tp,
              lock2SolvedChallengeIds: [...tp.lock2SolvedChallengeIds, challengeId],
              lastProgressAt: elapsed,
              auditLog: [
                ...tp.auditLog,
                { at: nowTs, actor: currentPlayer.name, message: `Solved "${ch.title}" (digit ${ch.rewardDigit}).` },
              ],
            },
          },
        };
      });
      setStationAnswer('');
      setFeedback({ tone: 'ok', text: `Solved! Reward digit ${ch.rewardDigit} unlocked for the whole team.` });
      sound.success();
    } else {
      setFeedback({ tone: 'err', text: 'Not quite — double-check and try again!' });
    }
  };

  const submitLock2Code = () => {
    const requiredLen = teamChallenges.length;
    if (inCooldown || codeInput.trim().length !== requiredLen) return;
    const clean = codeInput.trim();
    const nowTs = Date.now();
    if (prog.lock2SolvedChallengeIds.length < requiredLen) {
      setFeedback({ tone: 'err', text: `Complete all ${requiredLen} mini-challenges first to unlock the code.` });
      return;
    }
    if (clean === teamLock2Code) {
      updateQuestData((prev) => {
        const s = prev as unknown as LastBellState;
        const tp = s.teamProgress[team.id];
        if (!tp || tp.currentLock !== 2) return prev;
        const elapsed = getTeamActiveElapsedMs(s, nowTs);
        return {
          ...s,
          teamProgress: {
            ...s.teamProgress,
            [team.id]: {
              ...tp,
              currentLock: 3,
              completedLocks: 2,
              lock2SolvedAt: elapsed,
              lastProgressAt: elapsed,
              lock2Submissions: [...tp.lock2Submissions, `${clean} ✓`],
              cooldownUntil: null,
              cooldownPausedRemainingMs: null,
              cooldownReason: null,
              recentUnlockAt: nowTs,
              auditLog: [
                ...tp.auditLog,
                { at: nowTs, actor: currentPlayer.name, message: `Cracked Lock 2 with code ${clean}.` },
              ],
            },
          },
        };
      });
      setFeedback({ tone: 'ok', text: 'Lock 2 opened! The final exit doors are unlocked.' });
      sound.success();
    } else {
      updateQuestData((prev) => {
        const s = prev as unknown as LastBellState;
        const tp = s.teamProgress[team.id];
        if (!tp || tp.currentLock !== 2) return prev;
        return {
          ...s,
          teamProgress: {
            ...s.teamProgress,
            [team.id]: {
              ...tp,
              lock2Submissions: [...tp.lock2Submissions, `${clean} ✗`],
              cooldownUntil: s.retryCooldownSec > 0 ? nowTs + s.retryCooldownSec * 1000 : null,
              cooldownPausedRemainingMs: questState.timer.paused && s.retryCooldownSec > 0 ? s.retryCooldownSec * 1000 : null,
              cooldownReason: 'Retry cooldown',
            },
          },
        };
      });
      setConfirmCode(false);
      setCodeInput('');
      setFeedback({ tone: 'err', text: `Incorrect order/code. Wait ${state.retryCooldownSec}s and enter digits 1→${requiredLen}.` });
    }
  };

  const castDoorVote = (door: LastBellDoorId) => {
    if (inCooldown || prog.currentLock !== 3 || prog.escaped) return;
    const nowTs = Date.now();
    updateQuestData((prev) => {
      const s = prev as unknown as LastBellState;
      const tp = s.teamProgress[team.id];
      if (!tp || tp.currentLock !== 3 || tp.escaped) return prev;
      if (tp.cooldownUntil && tp.cooldownUntil > nowTs) return prev;

      const nextVotes: Record<string, LastBellDoorId> = {
        ...tp.lock3Votes,
        [currentPlayer.id]: door,
      };
      const teamActive = room.players.filter((p) => p.teamId === team.id && p.connected);
      const pool = teamActive.length > 0 ? teamActive : room.players.filter((p) => p.teamId === team.id);
      const needed = Math.floor(pool.length / 2) + 1;

      const tally: Record<LastBellDoorId, number> = { A: 0, B: 0, C: 0 };
      for (const m of pool) {
        const v = nextVotes[m.id];
        if (v) tally[v] += 1;
      }

      const winningDoor = (['A', 'B', 'C'] as LastBellDoorId[]).find((d) => tally[d] >= needed) ?? null;

      if (!winningDoor) {
        return {
          ...s,
          teamProgress: {
            ...s.teamProgress,
            [team.id]: { ...tp, lock3Votes: nextVotes },
          },
        };
      }

      if (winningDoor === pack.lock3.correctDoor) {
        const elapsed = getTeamActiveElapsedMs(s, nowTs);
        return {
          ...s,
          firstEscapedTeamId: s.firstEscapedTeamId ?? team.id,
          firstEscapedAt: s.firstEscapedAt ?? nowTs,
          teamProgress: {
            ...s.teamProgress,
            [team.id]: {
              ...tp,
              lock3Votes: nextVotes,
              lock3History: [...tp.lock3History, { door: winningDoor, correct: true, at: nowTs }],
              completedLocks: 3,
              escaped: true,
              escapedAt: nowTs,
              completionMs: elapsed,
              lastProgressAt: elapsed,
              cooldownUntil: null,
              cooldownPausedRemainingMs: null,
              cooldownReason: null,
              recentUnlockAt: nowTs,
              auditLog: [
                ...tp.auditLog,
                { at: nowTs, actor: team.name, message: `Majority chose Door ${winningDoor} — ESCAPED in ${formatElapsed(elapsed)}!` },
              ],
            },
          },
        };
      }

      // Wrong door majority -> lock further door selection for wrongDoorPenaltySec
      return {
        ...s,
        teamProgress: {
          ...s.teamProgress,
          [team.id]: {
            ...tp,
            lock3Votes: {},
            lock3History: [...tp.lock3History, { door: winningDoor, correct: false, at: nowTs }],
            cooldownUntil: s.wrongDoorPenaltySec > 0 ? nowTs + s.wrongDoorPenaltySec * 1000 : null,
            cooldownPausedRemainingMs: questState.timer.paused && s.wrongDoorPenaltySec > 0 ? s.wrongDoorPenaltySec * 1000 : null,
            cooldownReason: `Wrong door (${winningDoor}) penalty`,
            auditLog: [
              ...tp.auditLog,
              { at: nowTs, actor: team.name, message: `Majority selected Door ${winningDoor} (incorrect). ${s.wrongDoorPenaltySec}s lockout.` },
            ],
          },
        },
      };
    });
    sound.tap();
  };

  const myClueIds = prog.lock1ClueAssignments[currentPlayer.id] ?? [];
  const myClues = pack.lock1.clues.filter((c) => myClueIds.includes(c.id));
  const myEvidenceIds = prog.lock3EvidenceAssignments[currentPlayer.id] ?? [];
  const myEvidence = pack.lock3.evidence.filter((e) => myEvidenceIds.includes(e.id));

  return (
    <div className="space-y-4">
      {/* Header status strip */}
      <div className="sq-card p-3.5 bg-[#D9ED9D]/45 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-7 h-7 rounded-lg border-2 border-[#282339] flex items-center justify-center font-bold text-xs shrink-0"
              style={{ backgroundColor: team.color }}
            >
              {team.symbol}
            </span>
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#7655B5] truncate">
                {team.name} · Lock {prog.currentLock} of 3
              </div>
              <div className="font-display font-extrabold text-base leading-tight truncate">
                {prog.currentLock === 1 ? pack.lock1.title : prog.currentLock === 2 ? pack.lock2.title : pack.lock3.title}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1">
            {[1, 2, 3].map((l) => (
              <span
                key={l}
                className={`w-7 h-7 rounded-lg border-2 border-[#282339] flex items-center justify-center ${
                  prog.completedLocks >= l ? 'bg-[#D9ED9D]' : prog.currentLock === l ? 'bg-[#FAF0B8]' : 'bg-white'
                }`}
              >
                {prog.completedLocks >= l ? <LockOpen className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              </span>
            ))}
          </div>
        </div>

        {/* Shared Hint Card */}
        {state.hintsEnabled && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#282339]/15 text-xs">
            {prog.hintUsed ? (
              <div className="flex items-start gap-2 text-[#282339] font-medium">
                <Lightbulb className="w-4 h-4 text-[#7655B5] shrink-0 mt-0.5" />
                <span>
                  <strong>Team Hint (Lock {prog.hintLock}):</strong> {prog.hintText}
                </span>
              </div>
            ) : !confirmHint ? (
              <button
                type="button"
                onClick={() => setConfirmHint(true)}
                className="sq-btn bg-[#FAF0B8] px-3 py-1.5 text-xs"
              >
                <Lightbulb className="w-3.5 h-3.5" /> Use Shared Hint Card (1 per team)
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold">Use your team’s ONLY hint? ({state.hintCooldownSec}s cooldown)</span>
                <button type="button" onClick={handleRequestHint} className="sq-btn bg-[#7655B5] text-white px-2.5 py-1 text-xs">
                  Confirm
                </button>
                <button type="button" onClick={() => setConfirmHint(false)} className="sq-btn bg-white px-2.5 py-1 text-xs">
                  Cancel
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Cooldown Alert */}
      {inCooldown && (
        <div className="p-3 rounded-xl border-2 border-[#282339] bg-[#F8DCD6] flex items-center gap-2 text-xs font-bold">
          <Clock className="w-4 h-4 shrink-0" />
          <span>
            {prog.cooldownReason ?? 'Cooldown active'}: submissions pause for <strong>{cdSec}s</strong>. Keep talking and reviewing clues!
          </span>
        </div>
      )}

      {feedback && (
        <div
          className={`p-3 rounded-xl border-2 border-[#282339] text-xs font-bold ${
            feedback.tone === 'ok' ? 'bg-[#D9ED9D]' : 'bg-[#F8DCD6]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* ---------------- LOCK 1: THE MISSING PIECES ---------------- */}
      {prog.currentLock === 1 && (
        <div className="space-y-4">
          <div className="sq-card p-4 bg-white space-y-3">
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider text-[#7655B5]">
                Private Clues — Read Aloud to Your Team
              </p>
              <p className="text-xs text-[#282339]/75">{pack.lock1.prompt}</p>
            </div>
            <div className="space-y-2">
              {myClues.map((clue, idx) => (
                <div key={clue.id} className="p-3 rounded-xl border-2 border-[#282339] bg-[#E6DBFA]/50 text-sm font-bold leading-snug">
                  <span className="font-mono text-[11px] uppercase text-[#7655B5] block mb-0.5">
                    Clue Packet {idx + 1}
                  </span>
                  {clue.text}
                </div>
              ))}
            </div>
          </div>

          <div className="sq-card p-4 bg-[#F3F1F7] space-y-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-[#7655B5] flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5" /> Enter 4-Digit Access Code
              </span>
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                disabled={inCooldown}
                value={codeInput}
                onChange={(e) => {
                  setCodeInput(e.target.value.replace(/\D/g, '').slice(0, 4));
                  setConfirmCode(false);
                }}
                placeholder="• • • •"
                className="sq-input font-mono text-2xl tracking-[0.5em] text-center bg-white"
              />
            </label>
            {!confirmCode ? (
              <button
                type="button"
                disabled={inCooldown || codeInput.length !== 4}
                onClick={() => setConfirmCode(true)}
                className="sq-btn w-full bg-[#7655B5] text-white py-2.5 text-sm disabled:opacity-50"
              >
                Submit Code
              </button>
            ) : (
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={inCooldown}
                  onClick={submitLock1Code}
                  className="sq-btn flex-1 bg-[#D9ED9D] py-2.5 text-sm"
                >
                  <Check className="w-4 h-4" /> Confirm {codeInput}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmCode(false)}
                  className="sq-btn bg-white px-4 py-2.5 text-sm"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ---------------- LOCK 2: DIVIDE AND CONQUER ---------------- */}
      {prog.currentLock === 2 && (
        <div className="space-y-4">
          <div className="text-xs font-bold text-[#7655B5] flex items-center justify-between px-1">
            <span>{teamChallenges.length} stations (1 per player) — split up & solve!</span>
            <span className="font-mono">{prog.lock2SolvedChallengeIds.length}/{teamChallenges.length} solved</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {teamChallenges.map((ch, idx) => {
              const solved = prog.lock2SolvedChallengeIds.includes(ch.id);
              const viewers = Object.entries(prog.lock2Viewing).filter(
                ([pid, cid]) => cid === ch.id && room.players.some((p) => p.id === pid && p.teamId === team.id)
              ).length;
              const isSelected = activeStationId === ch.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    setActiveStationId(ch.id);
                    setStationAnswer('');
                  }}
                  className={`p-3 rounded-xl border-2 border-[#282339] text-left space-y-1 cursor-pointer transition-transform ${
                    solved ? 'bg-[#D9ED9D]' : isSelected ? 'bg-[#E6DBFA] -translate-y-0.5' : 'bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-mono font-bold uppercase text-[#7655B5]">
                    <span>#{idx + 1} {CHALLENGE_LABELS[ch.type]}</span>
                    {solved ? <Check className="w-3.5 h-3.5 text-[#282339]" /> : <Users className="w-3 h-3" />}
                  </div>
                  <div className="font-display font-extrabold text-sm leading-tight">{ch.title}</div>
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span>{solved ? `Digit: ${ch.rewardDigit}` : 'Available'}</span>
                    <span className="text-[#282339]/60">{viewers} viewing</span>
                  </div>
                </button>
              );
            })}
          </div>

          {(() => {
            const active = teamChallenges.find((c) => c.id === activeStationId) ?? teamChallenges[0];
            const solved = prog.lock2SolvedChallengeIds.includes(active.id);
            return (
              <div className="sq-card p-4 bg-white space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#7655B5]">
                    {CHALLENGE_LABELS[active.type]}
                  </span>
                  {solved && (
                    <span className="font-mono font-extrabold text-xs px-2 py-0.5 rounded bg-[#D9ED9D] border border-[#282339]">
                      Reward Digit: {active.rewardDigit}
                    </span>
                  )}
                </div>
                <h3 className="font-display font-extrabold text-lg">{active.title}</h3>
                {active.visual && <VisualPuzzleGraphic spec={active.visual} />}
                <p className="text-sm font-medium leading-snug">{active.prompt}</p>
                {!solved ? (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={stationAnswer}
                      onChange={(e) => setStationAnswer(e.target.value)}
                      placeholder="Type answer…"
                      className="sq-input text-sm flex-1"
                    />
                    <button
                      type="button"
                      onClick={() => submitMiniChallenge(active.id)}
                      className="sq-btn bg-[#7655B5] text-white px-4 py-2 text-sm shrink-0"
                    >
                      Verify
                    </button>
                  </div>
                ) : (
                  <div className="p-2.5 rounded-lg bg-[#D9ED9D]/60 border border-[#282339] text-xs font-bold">
                    Completed for your whole team! Switch to any unfinished station above.
                  </div>
                )}
              </div>
            );
          })()}

          <div className="sq-card p-4 bg-[#F3F1F7] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
              <span className="uppercase tracking-wider text-[#7655B5]">
                Assembled Code (1 → {teamChallenges.length})
              </span>
              <span className="font-mono">
                {teamChallenges
                  .map((c) => (prog.lock2SolvedChallengeIds.includes(c.id) ? c.rewardDigit : '_'))
                  .join(' ')}
              </span>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={teamChallenges.length}
                disabled={inCooldown || prog.lock2SolvedChallengeIds.length < teamChallenges.length}
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.replace(/\D/g, '').slice(0, teamChallenges.length))}
                placeholder={`${teamChallenges.length}-digit code`}
                className="sq-input font-mono text-xl tracking-[0.25em] text-center bg-white flex-1"
              />
              <button
                type="button"
                disabled={
                  inCooldown ||
                  prog.lock2SolvedChallengeIds.length < teamChallenges.length ||
                  codeInput.length !== teamChallenges.length
                }
                onClick={submitLock2Code}
                className="sq-btn bg-[#D9ED9D] px-4 py-2 text-sm disabled:opacity-50"
              >
                Unlock
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- LOCK 3: THE FINAL DECISION ---------------- */}
      {prog.currentLock === 3 && (
        <div className="space-y-4">
          <div className="sq-card p-4 bg-white space-y-3">
            <div className="space-y-0.5">
              <p className="text-xs font-bold uppercase tracking-wider text-[#7655B5]">
                Your Private Evidence ({myEvidence.length})
              </p>
              <p className="text-xs text-[#282339]/75">{pack.lock3.prompt}</p>
            </div>
            <div className="space-y-2">
              {myEvidence.map((ev) => {
                const badge = RELIABILITY_STYLES[ev.sourceType];
                return (
                  <div key={ev.id} className="p-3 rounded-xl border-2 border-[#282339] bg-[#F3F1F7] space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono font-bold">
                      <span className={`px-2 py-0.5 rounded border border-[#282339] uppercase ${badge.cls}`}>
                        {badge.label}
                      </span>
                      <span className="text-[#282339]/70">{ev.timestamp} · {ev.source}</span>
                    </div>
                    <p className="text-sm font-bold leading-snug">{ev.text}</p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="sq-card p-4 bg-[#FAF0B8]/40 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs font-bold">
              <span className="uppercase tracking-wider text-[#7655B5]">
                Vote for the Exit Door (Majority Confirms: {majorityNeeded} votes)
              </span>
            </div>
            <div className="grid gap-2">
              {pack.lock3.doors.map((door) => {
                const myVote = prog.lock3Votes[currentPlayer.id] === door.id;
                const count = votingPool.filter((m) => prog.lock3Votes[m.id] === door.id).length;
                return (
                  <button
                    key={door.id}
                    type="button"
                    disabled={inCooldown}
                    onClick={() => castDoorVote(door.id)}
                    className={`p-3 rounded-xl border-2 border-[#282339] flex items-center justify-between gap-3 text-left cursor-pointer disabled:opacity-50 ${
                      myVote ? 'bg-[#7655B5] text-white' : 'bg-white text-[#282339]'
                    }`}
                  >
                    <div>
                      <div className="font-display font-extrabold text-base">{door.label}</div>
                      <div className={`text-xs ${myVote ? 'text-white/80' : 'text-[#282339]/70'}`}>
                        {door.subtitle}
                      </div>
                    </div>
                    <span className={`font-mono font-extrabold text-sm px-2.5 py-1 rounded border border-[#282339] ${myVote ? 'bg-[#D9ED9D] text-[#282339]' : 'bg-[#F3F1F7]'}`}>
                      {count}/{majorityNeeded}
                    </span>
                  </button>
                );
              })}
            </div>
            {prog.lock3History.length > 0 && (
              <div className="text-[11px] font-bold text-[#B42318] flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                Previously locked out: {prog.lock3History.filter((h) => !h.correct).map((h) => `Door ${h.door}`).join(', ')}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

// =========================================================================
// COMMON DISPLAY (Strict 16:9 single screen — ZERO scrolling, ZERO spoilers)
// =========================================================================
const LastBellDisplayView: React.FC<QuestContextProps> = ({ room, questState }) => {
  const state = questState.data as unknown as LastBellState;
  const ranked = computeLastBellResults(state, room);
  const firstEscapedTeam = state.firstEscapedTeamId
    ? room.teams.find((t) => t.id === state.firstEscapedTeamId)
    : null;
  const firstEscapedProg = firstEscapedTeam ? state.teamProgress[firstEscapedTeam.id] : null;
  const recentFirstCelebration =
    Boolean(state.firstEscapedAt && Date.now() - state.firstEscapedAt < 9000);

  return (
    <div className="w-full h-[calc(100vh-140px)] max-h-[760px] flex flex-col justify-between gap-4 overflow-hidden">
      {/* Header Banner */}
      <div className="text-center space-y-1 shrink-0">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg border-2 border-[#282339] bg-[#D9ED9D] text-xs font-mono font-bold uppercase tracking-widest">
          <Bell className="w-3.5 h-3.5" /> Grand Finale · Escape Room
        </div>
        <h1 className="text-4xl sm:text-5xl font-display font-extrabold tracking-tight text-[#282339]">
          THE LAST BELL
        </h1>
        <p className="text-sm sm:text-base font-bold text-[#7655B5]">
          Many minds. Three locks. One way out.
        </p>
      </div>

      {/* Brief non-blocking celebration for first team out */}
      {recentFirstCelebration && firstEscapedTeam && firstEscapedProg && (
        <div className="mx-auto px-5 py-2 rounded-xl border-2 border-[#282339] bg-[#FAF0B8] flex items-center gap-2 text-sm font-display font-extrabold sq-animate-pop shrink-0">
          <Sparkles className="w-4 h-4 text-[#7655B5]" />
          {firstEscapedTeam.name} escaped first in {formatElapsed(firstEscapedProg.completionMs)}! Other teams keep going!
        </div>
      )}

      {/* Teams Progress Board (zero clues, zero answers, zero doors revealed) */}
      <div className="flex-1 min-h-0 flex flex-col justify-center">
        <div
          className={`grid gap-3 w-full max-w-6xl mx-auto ${
            room.teams.length <= 4 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
          }`}
        >
          {ranked.map((r) => {
            const team = room.teams.find((t) => t.id === r.teamId);
            const prog = state.teamProgress[r.teamId];
            if (!team || !prog) return null;
            return (
              <div
                key={team.id}
                className={`sq-card p-4 flex flex-col justify-between gap-3 ${
                  prog.escaped ? 'bg-[#D9ED9D]' : 'bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono font-extrabold text-xl w-8 shrink-0">#{r.rank}</span>
                    <span
                      className="w-9 h-9 rounded-xl border-2 border-[#282339] flex items-center justify-center font-bold text-lg shrink-0"
                      style={{ backgroundColor: team.color }}
                    >
                      {team.symbol}
                    </span>
                    <div className="min-w-0">
                      <div className="font-display font-extrabold text-xl truncate">{team.name}</div>
                      <div className="text-xs font-bold text-[#282339]/70">
                        {prog.escaped
                          ? `ESCAPED — ${formatElapsed(prog.completionMs)}`
                          : `Subquest ${prog.currentLock} · ${prog.completedLocks}/3 Locks`}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {[1, 2, 3].map((l) => {
                    const open = prog.completedLocks >= l;
                    const recentlyOpened = open && prog.recentUnlockAt && Date.now() - prog.recentUnlockAt < 3000;
                    return (
                      <div
                        key={l}
                        className={`py-2 px-2 rounded-xl border-2 border-[#282339] flex items-center justify-center gap-1.5 text-xs font-display font-extrabold ${
                          open ? 'bg-white' : prog.currentLock === l && !prog.escaped ? 'bg-[#FAF0B8]' : 'bg-[#F3F1F7] text-[#282339]/55'
                        } ${recentlyOpened ? 'sq-animate-pop' : ''}`}
                      >
                        {open ? (
                          <LockOpen className="w-4 h-4 text-[#7655B5]" />
                        ) : (
                          <Lock className="w-4 h-4" />
                        )}
                        {open ? 'OPEN' : `LOCK ${l}`}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Legend (no private spoilers) */}
      <div className="shrink-0 flex flex-wrap items-center justify-center gap-4 text-xs font-bold text-[#282339]/70">
        <span className="inline-flex items-center gap-1.5">
          <ShieldAlert className="w-3.5 h-3.5 text-[#7655B5]" /> Clues, access codes & exit doors remain private on team phones
        </span>
      </div>
    </div>
  );
};

// =========================================================================
// QUEST MODULE EXPORT
// =========================================================================
export const lastBellModule: QuestModule = {
  id: 'the-last-bell',
  name: 'The Last Bell',
  shortTagline: 'Many minds. Three locks. One way out.',
  description:
    'A 3-lock team escape room where every player holds part of the solution. Clues and responsibilities scale dynamically for teams of 3, 4, 5, 8, or more.',
  instructions: [
    'All teams race simultaneously through 3 locks in order: Missing Pieces → Divide & Conquer → Final Decision.',
    'Lock 1 splits private clues across your team — read them aloud to crack the 4-digit code.',
    'Lock 2 opens 1 challenging mini-puzzle per player — solve them in parallel and assemble the code.',
    'Lock 3 delivers private evidence cards — weigh reliability and timestamps to reach a majority door vote.',
  ],
  categories: ['Leadership', 'Communication', 'Strategy', 'Teamwork', 'Problem-solving'],
  skillsUnlocked:
    'Strong teams share information, distribute responsibility effectively and make decisions together using the best available evidence.',
  estimatedDurationMin: 10,
  minParticipants: 3,
  maxParticipants: 120,
  teamSizeRequirement: 'Minimum 3 players per team; clues & puzzles dynamically adapt to any team size (3+).',
  visualIdentity: {
    pastelBg: '#D9ED9D',
    accentColor: '#7655B5',
    borderColor: '#282339',
    iconName: 'Bell',
    badgeLabel: 'Quest 05 · Finale',
  },
  defaultEnabled: true,
  defaultRounds: 3,
  defaultConfig: {
    timeLimits: { escape: 600 },
    packId: DEFAULT_LAST_BELL_PACKS[0].id,
    hintsEnabled: true,
    hintCooldownSec: 20,
    retryCooldownSec: 15,
    wrongDoorPenaltySec: 30,
  },
  defaultScoringWeights: {
    completionTime: 1,
    locksCompleted: 1,
    miniChallenges: 1,
  },
  phases: [
    { id: 'escape', label: 'Escape Room Active' },
  ],
  createInitialState: (room, item): Record<string, unknown> => {
    const packId = String(item.config.packId ?? DEFAULT_LAST_BELL_PACKS[0].id);
    const pack = getPack(room, packId);
    const durationSec = Number(item.config.timeLimits?.escape ?? 600);
    const hintsEnabled = item.config.hintsEnabled !== false;
    const hintCooldownSec = Number(item.config.hintCooldownSec ?? 20);
    const retryCooldownSec = Number(item.config.retryCooldownSec ?? 15);
    const wrongDoorPenaltySec = Number(item.config.wrongDoorPenaltySec ?? 30);
    const now = Date.now();

    const customWords = getActiveEventWords(room);
    const teamProgress: Record<string, LastBellTeamProgress> = {};
    room.teams.forEach((team, teamIdx) => {
      const members = room.players.filter((p) => p.teamId === team.id);
      const memberIds = members.map((m) => m.id);
      const lock2Set = buildTeamLock2Challenges(pack, Math.max(1, members.length), customWords, teamIdx);
      teamProgress[team.id] = {
        teamId: team.id,
        currentLock: 1,
        completedLocks: 0,
        escaped: false,
        escapedAt: null,
        completionMs: null,
        lastProgressAt: null,
        lock1ClueAssignments: distributeItemsDynamically(pack.lock1.clues, memberIds, teamIdx),
        lock1Submissions: [],
        lock1SolvedAt: null,
        lock2Challenges: lock2Set.challenges,
        lock2Code: lock2Set.code,
        lock2SolvedChallengeIds: [],
        lock2Viewing: {},
        lock2Submissions: [],
        lock2SolvedAt: null,
        lock3EvidenceAssignments: distributeItemsDynamically(pack.lock3.evidence, memberIds, teamIdx),
        lock3Votes: {},
        lock3History: [],
        hintUsed: false,
        hintUsedBy: null,
        hintUsedAt: null,
        hintLock: null,
        hintText: null,
        cooldownUntil: null,
        cooldownPausedRemainingMs: null,
        cooldownReason: null,
        recentUnlockAt: null,
        auditLog: [],
      };
    });

    const initial: LastBellState = {
      packId: pack.id,
      durationSec,
      hintsEnabled,
      hintCooldownSec,
      retryCooldownSec,
      wrongDoorPenaltySec,
      startedAt: now,
      totalPausedMs: 0,
      firstEscapedTeamId: null,
      firstEscapedAt: null,
      teamProgress,
    };
    return initial as unknown as Record<string, unknown>;
  },
  HostView: LastBellHostView,
  PlayerView: LastBellPlayerView,
  DisplayView: LastBellDisplayView,
};
