import React, { useEffect, useMemo, useState } from 'react';
import { Check, SkipForward, Sparkles, Lock, Play, Award, X, Users } from 'lucide-react';
import { DEFAULT_FIT_CHALLENGES, FIT_CATEGORIES, type FitChallenge } from '../../data/fitContent';
import { getActiveWordFolders } from '../../data/wordFolders';
import { computeCompetitionRanks } from '../../engine/scoring';
import type { QuestContextProps, QuestModule, RoomState } from '../../engine/types';
import { ProgressBar, formatElapsed } from '../../components/SharedUI';
import { sound } from '../../engine/sound';

interface FitSubmission {
  challengeId: string;
  answer: string;
  isCorrect: boolean | null; // null = awaiting host approval (creative)
  submittedAt: number;
  usedSkip?: boolean;
}

interface FitState {
  categories: string[];
  categoriesByTeam?: Record<string, string[]>; // teamId -> exactly (teamSize + 1) categories
  selections: Record<string, string>; // playerId -> category
  lockedSelections: boolean;
  skipUsedByTeam: Record<string, boolean>;
  assignedChallenges: Record<string, string>; // playerId -> challengeId
  submissions: Record<string, FitSubmission>;
  teamCompletedAt: Record<string, number>;
  challengePhaseStartedAt: number | null;
}

function getAllChallenges(room: RoomState): FitChallenge[] {
  const roomCustom = room.customContent['find-your-fit'];
  const custom = Array.isArray((roomCustom as { challenges?: FitChallenge[] })?.challenges)
    ? ((roomCustom as { challenges: FitChallenge[] }).challenges)
    : [];
  const folderChallenges: FitChallenge[] = [];
  for (const folder of getActiveWordFolders(room)) {
    folder.words.forEach((word, idx) => {
      folderChallenges.push({
        id: `wf_${folder.id}_${idx}`,
        category: folder.name,
        type: 'creative',
        prompt: `In one sharp sentence, pitch or explain "${word}" so anyone in the room gets it.`,
        correctAnswer: 'Host Approval',
      });
    });
  }
  return [...DEFAULT_FIT_CHALLENGES, ...custom, ...folderChallenges];
}

function getCategories(room: RoomState): string[] {
  const all = getAllChallenges(room);
  return Array.from(new Set([...FIT_CATEGORIES, ...all.map((c) => c.category)]));
}

function getTeamCategoryPool(state: FitState, teamId: string, fallbackAll: string[]): string[] {
  const scoped = state.categoriesByTeam?.[teamId];
  if (Array.isArray(scoped) && scoped.length > 0) return scoped;
  return fallbackAll;
}

function pickChallenge(
  category: string,
  all: FitChallenge[],
  excludeId?: string
): FitChallenge {
  const pool = all.filter((c) => c.category === category && c.id !== excludeId);
  const fallback = all.filter((c) => c.category === category);
  const list = pool.length > 0 ? pool : fallback.length > 0 ? fallback : all;
  return list[Math.floor(Math.random() * list.length)];
}

function computeFitResults(
  state: FitState,
  room: QuestContextProps['room']
) {
  const startAt = state.challengePhaseStartedAt ?? Date.now();
  return computeCompetitionRanks(
    room.teams.map((team) => {
      const members = room.players.filter((p) => p.teamId === team.id);
      const total = members.length || 1;
      const submitted = members.filter((p) => Boolean(state.submissions[p.id]));
      const correct = submitted.filter((p) => state.submissions[p.id]?.isCorrect === true).length;
      const pct = Math.round((correct / total) * 100);
      const completedAt = state.teamCompletedAt[team.id] ?? null;
      const elapsed = completedAt ? Math.max(0, completedAt - startAt) : null;
      return {
        teamId: team.id,
        rawScore: pct,
        rawLabel: `${pct}% (${correct}/${members.length})`,
        tieBreakerMs: elapsed,
        breakdown: {
          Correct: `${correct}/${members.length}`,
          Accuracy: `${pct}%`,
          Time: formatElapsed(elapsed),
        },
      };
    })
  );
}

const FitHostView: React.FC<QuestContextProps> = ({
  room,
  lineupItem,
  questState,
  updateQuestData,
  setQuestPhase,
  updateQuestState,
  completeQuest,
}) => {
  const state = questState.data as unknown as FitState;
  const allChallenges = useMemo(() => getAllChallenges(room), [room]);
  const selectSec = Number(lineupItem.config.timeLimits?.select ?? 60);
  const challengeSec = Number(lineupItem.config.timeLimits?.challenge ?? 90);

  const pendingCreative = room.players.filter(
    (p) => state.submissions[p.id] && state.submissions[p.id].isCorrect === null
  );

  const lockAndStartChallenges = () => {
    const now = Date.now();
    const dataUpdater = (prev: Record<string, unknown>) => {
      const s = prev as unknown as FitState;
      const selections = { ...s.selections };
      const assignedChallenges = { ...s.assignedChallenges };
      const allCats = getCategories(room);

      // Ensure every player has a unique category from their team's (x + 1) pool
      for (const team of room.teams) {
        const members = room.players.filter((p) => p.teamId === team.id);
        const teamCats = getTeamCategoryPool(s, team.id, allCats);
        const used = new Set<string>(
          members.map((m) => selections[m.id]).filter(Boolean)
        );
        for (const m of members) {
          if (!selections[m.id]) {
            const free = teamCats.find((c) => !used.has(c)) ?? allCats.find((c) => !used.has(c)) ?? allCats[0];
            selections[m.id] = free;
            used.add(free);
          }
          if (!assignedChallenges[m.id]) {
            assignedChallenges[m.id] = pickChallenge(selections[m.id], allChallenges).id;
          }
        }
      }
      return {
        ...s,
        selections,
        assignedChallenges,
        lockedSelections: true,
        challengePhaseStartedAt: now,
      };
    };

    if (updateQuestState) {
      updateQuestState({ dataUpdater, phase: 'challenge', timerDurationSec: challengeSec });
    } else {
      updateQuestData(dataUpdater);
      setQuestPhase('challenge', challengeSec);
    }
    sound.success();
  };

  const simulateCategoryPicks = () => {
    const allCats = getCategories(room);
    updateQuestData((prev) => {
      const s = prev as unknown as FitState;
      const next = { ...s.selections };
      for (const team of room.teams) {
        const members = room.players.filter((p) => p.teamId === team.id);
        const teamCats = getTeamCategoryPool(s, team.id, allCats);
        const used = new Set<string>(members.map((m) => next[m.id]).filter(Boolean));
        const shuffled = [...teamCats].sort(() => Math.random() - 0.5);
        for (const m of members) {
          if (!next[m.id]) {
            const pick = shuffled.find((c) => !used.has(c)) ?? teamCats[0] ?? allCats[0];
            next[m.id] = pick;
            used.add(pick);
          }
        }
      }
      return { ...s, selections: next };
    });
    sound.tap();
  };

  const gradeSubmission = (playerId: string, approved: boolean) => {
    updateQuestData((prev) => {
      const s = prev as unknown as FitState;
      const sub = s.submissions[playerId];
      if (!sub) return prev;
      return {
        ...s,
        submissions: {
          ...s.submissions,
          [playerId]: { ...sub, isCorrect: approved },
        },
      };
    });
    sound.tap();
  };

  return (
    <div className="space-y-5">
      {/* Phase Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl border-2 border-[#282339] bg-[#F8DCD6]">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#282339]/70">
            Active Phase
          </p>
          <p className="text-lg font-display font-bold">
            {questState.phase === 'select'
              ? 'Phase 1: Category Selection (Team-Unique)'
              : 'Phase 2: Simultaneous Individual Challenges'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {questState.phase === 'select' && (
            <>
              <button
                type="button"
                onClick={simulateCategoryPicks}
                className="sq-btn bg-white px-3.5 py-2 text-xs"
              >
                <Users className="w-4 h-4" />
                Auto-Fill Missing Picks
              </button>
              <button
                type="button"
                onClick={() => setQuestPhase('select', selectSec)}
                className="sq-btn bg-white px-3.5 py-2 text-xs"
              >
                Reset {selectSec}s Timer
              </button>
              <button
                type="button"
                onClick={lockAndStartChallenges}
                className="sq-btn bg-[#7655B5] text-white px-4 py-2 text-sm"
              >
                <Lock className="w-4 h-4" />
                Lock & Start Challenges
              </button>
            </>
          )}
          {questState.phase === 'challenge' && (
            <>
              <button
                type="button"
                onClick={() => completeQuest(computeFitResults(state, room))}
                className="sq-btn bg-[#7655B5] text-white px-4 py-2 text-sm"
              >
                <Award className="w-4 h-4" />
                {pendingCreative.length > 0
                  ? `Finalize (${pendingCreative.length} ungraded)`
                  : 'Finalize & Reveal Results'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Creative grading note */}
      <div className="p-3 rounded-xl border-2 border-[#282339]/25 bg-[#FAF0B8]/45 text-xs font-medium text-[#282339]/85">
        <strong>How scoring works:</strong> Trivia/logic/word answers auto-grade. Creative prompts (e.g. Zombie Apocalypse, Exam Room) appear below for you to <strong>Approve</strong> (1 point) or <strong>Reject</strong> (0 points). Teams are ranked by % of correct answers, with completion time breaking ties. Each team of <em>x</em> players sees <strong>x + 1 categories</strong>.
      </div>

      {/* Team Progress Grid */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {room.teams.map((team) => {
          const members = room.players.filter((p) => p.teamId === team.id);
          const picked = members.filter((p) => Boolean(state.selections[p.id])).length;
          const done = members.filter((p) => Boolean(state.submissions[p.id])).length;
          const correct = members.filter((p) => state.submissions[p.id]?.isCorrect === true).length;
          const skipUsed = Boolean(state.skipUsedByTeam[team.id]);
          const value = questState.phase === 'select' ? picked : done;

          return (
            <div key={team.id} className="sq-card-sm p-4 space-y-2.5">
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
                  {value}/{members.length}
                </span>
              </div>
              <ProgressBar value={value} max={Math.max(1, members.length)} color="#7655B5" />
              <div className="flex items-center justify-between text-xs text-[#282339]/75 font-medium">
                <span>
                  {questState.phase === 'select'
                    ? `${picked} categories locked`
                    : `${correct} correct · ${done} done`}
                </span>
                <span>Skip Card: {skipUsed ? 'Used' : 'Available'}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Host Approval Queue for Creative Answers */}
      {pendingCreative.length > 0 && (
        <div className="sq-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-display font-bold text-base flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#7655B5]" />
              Creative Answers Awaiting Approval ({pendingCreative.length})
            </h4>
          </div>
          <div className="divide-y-2 divide-[#282339]/10">
            {pendingCreative.map((p) => {
              const sub = state.submissions[p.id];
              const ch = allChallenges.find((c) => c.id === sub.challengeId);
              const team = room.teams.find((t) => t.id === p.teamId);
              return (
                <div key={p.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="text-xs font-bold text-[#282339]/65">
                      {p.name} · {team?.name ?? 'No Team'} · {ch?.category}
                    </div>
                    <p className="text-xs text-[#282339]/80">{ch?.prompt}</p>
                    <p className="text-sm font-bold text-[#282339]">“{sub.answer}”</p>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => gradeSubmission(p.id, true)}
                      className="sq-btn bg-[#D9ED9D] px-3 py-1.5 text-xs"
                    >
                      <Check className="w-4 h-4" /> Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => gradeSubmission(p.id, false)}
                      className="sq-btn bg-[#F8DCD6] px-3 py-1.5 text-xs"
                    >
                      <X className="w-4 h-4" /> Reject
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

const FitPlayerView: React.FC<QuestContextProps> = ({
  room,
  questState,
  currentPlayer,
  updateQuestData,
}) => {
  const state = questState.data as unknown as FitState;
  const allChallenges = useMemo(() => getAllChallenges(room), [room]);
  const allCategories = useMemo(() => getCategories(room), [room]);
  const [answerInput, setAnswerInput] = useState('');
  const [memoryVisible, setMemoryVisible] = useState(true);

  const playerId = currentPlayer?.id ?? '';
  const teamId = currentPlayer?.teamId ?? '';
  const categories = useMemo(
    () => getTeamCategoryPool(state, teamId, allCategories),
    [state, teamId, allCategories]
  );
  const myCategory = state.selections[playerId];
  const teammates = room.players.filter((p) => p.teamId === teamId && p.id !== playerId);
  const takenByTeammates = new Map<string, string>();
  teammates.forEach((m) => {
    const c = state.selections[m.id];
    if (c) takenByTeammates.set(c, m.name);
  });

  const myChallenge = allChallenges.find((c) => c.id === state.assignedChallenges[playerId]);
  const mySub = state.submissions[playerId];
  const skipUsed = Boolean(state.skipUsedByTeam[teamId]);

  useEffect(() => {
    setAnswerInput('');
  }, [playerId, myChallenge?.id]);

  useEffect(() => {
    if (myChallenge?.type === 'memory') {
      setMemoryVisible(true);
      const sec = myChallenge.memoryDisplaySec ?? 5;
      const t = window.setTimeout(() => setMemoryVisible(false), sec * 1000);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [myChallenge?.id, myChallenge?.type, myChallenge?.memoryDisplaySec]);

  const assignMissingChallenge = () => {
    if (!playerId || !teamId) return;
    updateQuestData((prev) => {
      const s = prev as unknown as FitState;
      if (s.assignedChallenges[playerId]) return prev;
      const used = new Set(
        room.players
          .filter((p) => p.teamId === teamId && p.id !== playerId)
          .map((p) => s.selections[p.id])
          .filter(Boolean)
      );
      const pickedCat = s.selections[playerId] ?? categories.find((c) => !used.has(c)) ?? categories[0];
      const ch = pickChallenge(pickedCat, allChallenges);
      return {
        ...s,
        selections: { ...s.selections, [playerId]: pickedCat },
        assignedChallenges: { ...s.assignedChallenges, [playerId]: ch.id },
      };
    });
  };

  useEffect(() => {
    if (questState.phase === 'challenge' && playerId && teamId && !mySub && !myChallenge) {
      assignMissingChallenge();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questState.phase, playerId, teamId, mySub, myChallenge?.id]);

  if (!currentPlayer || !teamId) {
    return <p className="text-center text-sm font-medium p-6">Waiting for host to assign your team…</p>;
  }

  if (questState.phase === 'select') {
    return (
      <div className="space-y-4">
        <div className="p-4 rounded-2xl border-2 border-[#282339] bg-[#F8DCD6]">
          <h3 className="font-display font-bold text-lg">Claim your unique category</h3>
          <p className="text-sm text-[#282339]/80 mt-1">
            Discuss with your team! No two teammates can lock the same category.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {categories.map((cat) => {
            const owner = takenByTeammates.get(cat);
            const selected = myCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                disabled={Boolean(owner) || state.lockedSelections}
                onClick={() => {
                  updateQuestData((prev) => {
                    const s = prev as unknown as FitState;
                    const teammateHasIt = room.players.some(
                      (p) => p.teamId === teamId && p.id !== playerId && s.selections[p.id] === cat
                    );
                    if (teammateHasIt || s.lockedSelections) return prev;
                    return { ...s, selections: { ...s.selections, [playerId]: cat } };
                  });
                  sound.tap();
                }}
                className={`p-3 rounded-xl border-2 border-[#282339] text-left transition-all min-h-[58px] ${
                  selected
                    ? 'bg-[#D9ED9D] shadow-[3px_3px_0px_#282339]'
                    : owner
                      ? 'bg-[#F3F1F7] opacity-60 cursor-not-allowed'
                      : 'bg-white hover:bg-[#F8DCD6]/50'
                }`}
              >
                <div className="font-display font-bold text-sm leading-tight">{cat}</div>
                <div className="text-[11px] text-[#282339]/70 mt-0.5 truncate">
                  {selected ? 'Your pick' : owner ? `Reserved: ${owner}` : 'Available'}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // Challenge Phase
  if (mySub) {
    return (
      <div className="sq-card p-6 text-center space-y-3 bg-[#D9ED9D]">
        <Check className="w-10 h-10 mx-auto text-[#282339]" />
        <h3 className="font-display font-bold text-2xl">Answer Locked!</h3>
        <p className="text-sm text-[#282339]/80">
          {mySub.isCorrect === null
            ? 'Submitted for host approval. Cheer on your teammates silently!'
            : 'Nice work! Waiting for the rest of your team to finish.'}
        </p>
      </div>
    );
  }

  if (!myChallenge) {
    return (
      <div className="sq-card p-6 text-center space-y-3">
        <p className="text-sm font-medium">Assigning your individual challenge…</p>
        <button
          type="button"
          onClick={assignMissingChallenge}
          className="sq-btn bg-[#7655B5] text-white px-4 py-2 text-xs"
        >
          Assign My Challenge
        </button>
      </div>
    );
  }

  const submitAnswer = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    const isCreative = myChallenge.type === 'creative';
    const isCorrect = isCreative
      ? null
      : trimmed.toLowerCase().replace(/[^a-z0-9]/g, '') ===
        myChallenge.correctAnswer.toLowerCase().replace(/[^a-z0-9]/g, '');

    const now = Date.now();
    updateQuestData((prev) => {
      const s = prev as unknown as FitState;
      const submissions = {
        ...s.submissions,
        [playerId]: {
          challengeId: myChallenge.id,
          answer: trimmed,
          isCorrect,
          submittedAt: now,
        },
      };
      const members = room.players.filter((p) => p.teamId === teamId);
      const allDone = members.every((m) => Boolean(submissions[m.id]));
      const teamCompletedAt = { ...s.teamCompletedAt };
      if (allDone && !teamCompletedAt[teamId]) {
        teamCompletedAt[teamId] = now;
      }
      return { ...s, submissions, teamCompletedAt };
    });
    sound.success();
  };

  const useSkipCard = () => {
    if (skipUsed) return;
    updateQuestData((prev) => {
      const s = prev as unknown as FitState;
      // Atomic guard: only consume once per team
      if (s.skipUsedByTeam[teamId]) return prev;
      const replacement = pickChallenge(myChallenge.category, allChallenges, myChallenge.id);
      return {
        ...s,
        skipUsedByTeam: { ...s.skipUsedByTeam, [teamId]: true },
        assignedChallenges: { ...s.assignedChallenges, [playerId]: replacement.id },
      };
    });
    setAnswerInput('');
    sound.twist();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <span className="font-display font-bold text-sm text-[#7655B5]">
          {myChallenge.category} · {myChallenge.type.toUpperCase()}
        </span>
        <button
          type="button"
          onClick={useSkipCard}
          disabled={skipUsed}
          className={`sq-btn px-3 py-1.5 text-xs ${skipUsed ? 'bg-[#F3F1F7]' : 'bg-[#FAF0B8]'}`}
        >
          <SkipForward className="w-3.5 h-3.5" />
          {skipUsed ? 'Team Skip Used' : 'Use Team Skip'}
        </button>
      </div>

      <div className="sq-card p-5 space-y-4">
        <p className="font-display font-bold text-lg leading-snug">{myChallenge.prompt}</p>

        {myChallenge.type === 'memory' && myChallenge.memoryPattern && (
          <div className="p-5 rounded-xl border-2 border-[#282339] bg-[#E6DBFA] text-center">
            {memoryVisible ? (
              <pre className="font-mono font-bold text-2xl whitespace-pre-wrap tracking-wide">
                {myChallenge.memoryPattern}
              </pre>
            ) : (
              <p className="text-sm font-bold text-[#282339]/70">Pattern hidden! Enter what you remember.</p>
            )}
          </div>
        )}

        {myChallenge.options ? (
          <div className="grid gap-2.5">
            {myChallenge.options.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => submitAnswer(opt)}
                className="sq-btn w-full bg-white hover:bg-[#D9ED9D] py-3.5 px-4 text-left justify-start text-sm font-sans font-bold whitespace-normal"
              >
                {opt}
              </button>
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            {myChallenge.type === 'creative' ? (
              <textarea
                rows={3}
                value={answerInput}
                onChange={(e) => setAnswerInput(e.target.value)}
                placeholder="Type your creative pitch…"
                className="sq-input"
              />
            ) : (
              <input
                type="text"
                value={answerInput}
                onChange={(e) => setAnswerInput(e.target.value)}
                placeholder="Type your answer…"
                className="sq-input"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') submitAnswer(answerInput);
                }}
              />
            )}
            <button
              type="button"
              onClick={() => submitAnswer(answerInput)}
              disabled={!answerInput.trim()}
              className="sq-btn w-full bg-[#7655B5] text-white py-3 text-base"
            >
              Submit Answer
            </button>
          </div>
        )}
      </div>

      <p className="text-center text-xs text-[#282339]/65">
        Solo phase — no helping teammates while answering!
      </p>
    </div>
  );
};

const FitDisplayView: React.FC<QuestContextProps> = ({ room, questState }) => {
  const state = questState.data as unknown as FitState;
  const startAt = state.challengePhaseStartedAt ?? Date.now();

  const teamRows = room.teams
    .map((team) => {
      const members = room.players.filter((p) => p.teamId === team.id);
      const picked = members.filter((p) => Boolean(state.selections[p.id])).length;
      const done = members.filter((p) => Boolean(state.submissions[p.id])).length;
      const completedAt = state.teamCompletedAt[team.id];
      const elapsed = completedAt ? Math.max(0, completedAt - startAt) : null;
      const pct = members.length > 0 ? Math.round(((questState.phase === 'select' ? picked : done) / members.length) * 100) : 0;
      return { team, members: members.length, picked, done, pct, elapsed };
    })
    .sort((a, b) => b.pct - a.pct || (a.elapsed ?? Infinity) - (b.elapsed ?? Infinity));

  return (
    <div className="space-y-6">
      <div className="text-center space-y-1">
        <p className="text-base font-bold text-[#7655B5] uppercase tracking-wider">
          {questState.phase === 'select' ? 'Phase 1 · Allocate Team Strengths' : 'Phase 2 · Individual Challenges Live'}
        </p>
        <h2 className="text-3xl sm:text-5xl font-display font-extrabold">
          {questState.phase === 'select'
            ? 'Every player picks ONE unique category'
            : 'All players answer solo — questions stay secret!'}
        </h2>
      </div>

      <div className="grid gap-4 max-w-5xl mx-auto">
        {teamRows.map(({ team, members, picked, done, pct, elapsed }, idx) => (
          <div key={team.id} className="sq-card p-5 flex items-center gap-5">
            <div className="font-mono font-bold text-2xl w-10 text-center text-[#282339]/55 tabular-nums">
              #{idx + 1}
            </div>
            <div
              className="w-12 h-12 rounded-xl border-2 border-[#282339] flex items-center justify-center font-bold text-xl shrink-0"
              style={{ backgroundColor: team.color }}
            >
              {team.symbol}
            </div>
            <div className="flex-1 min-w-0 space-y-2">
              <div className="flex items-baseline justify-between gap-4">
                <span className="font-display font-extrabold text-2xl truncate">{team.name}</span>
                <span className="font-mono font-bold text-xl tabular-nums shrink-0">
                  {questState.phase === 'select' ? `${picked}/${members} picked` : `${done}/${members} done`}
                  {elapsed != null && ` · ${formatElapsed(elapsed)}`}
                </span>
              </div>
              <ProgressBar value={pct} color={team.color === '#FFFFFF' ? '#7655B5' : '#7655B5'} height="h-5" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const findYourFitModule: QuestModule = {
  id: 'find-your-fit',
  name: 'Find Your Fit',
  shortTagline: 'Know your strengths. Own your lane.',
  description: 'Teams negotiate unique categories in 60 seconds, then every member tackles a solo challenge simultaneously. Includes one shared Team Skip Card.',
  instructions: [
    'Phase 1: Teams get 60 seconds to pick one unique category per player — no duplicates inside the same team.',
    'Phase 2: Everyone receives a solo challenge for their category. No helping teammates!',
    'Power-up: Each team shares ONE Skip Card to swap one question inside the same category.',
    'Scoring: Ranked by team percentage of correct answers, with completion time breaking ties.',
  ],
  categories: ['Leadership', 'Teamwork', 'General Knowledge', 'Problem-solving'],
  skillsUnlocked: 'The first step in building an effective team is understanding our own capabilities and recognising where others are better suited.',
  estimatedDurationMin: 8,
  minParticipants: 3,
  maxParticipants: 120,
  teamSizeRequirement: 'Minimum 3 players per team (category selections match team size; percentage-based fairness).',
  visualIdentity: {
    pastelBg: '#F8DCD6',
    accentColor: '#7655B5',
    borderColor: '#282339',
    iconName: 'Target',
    badgeLabel: 'Quest 01',
  },
  defaultEnabled: true,
  defaultRounds: 1,
  defaultConfig: {
    timeLimits: { select: 60, challenge: 90 },
  },
  defaultScoringWeights: { accuracy: 1, speedTieBreaker: 1 },
  phases: [
    { id: 'select', label: 'Category Selection' },
    { id: 'challenge', label: 'Individual Challenges' },
  ],
  createInitialState: (room) => {
    const allCats = getCategories(room);
    const activeFolderNames = new Set(getActiveWordFolders(room).map((f) => f.name));
    const categoriesByTeam: Record<string, string[]> = {};
    for (const team of room.teams) {
      const teamSize = Math.max(1, room.players.filter((p) => p.teamId === team.id).length);
      const targetCount = Math.min(allCats.length, teamSize + 1);
      // Prioritize active custom word folder categories so selected folders always appear
      const folderCats = allCats.filter((c) => activeFolderNames.has(c));
      const otherCats = allCats.filter((c) => !activeFolderNames.has(c)).sort(() => Math.random() - 0.5);
      categoriesByTeam[team.id] = [...folderCats, ...otherCats].slice(0, targetCount);
    }
    return {
      categories: allCats,
      categoriesByTeam,
      selections: {},
      lockedSelections: false,
      skipUsedByTeam: {},
      assignedChallenges: {},
      submissions: {},
      teamCompletedAt: {},
      challengePhaseStartedAt: null,
    };
  },
  HostView: FitHostView,
  PlayerView: FitPlayerView,
  DisplayView: FitDisplayView,
};
