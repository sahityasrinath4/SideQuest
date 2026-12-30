import React, { useEffect, useState } from 'react';
import { Award, Check, Megaphone, Play, Vote, Zap } from 'lucide-react';
import { DEFAULT_BAD_IDEAS, DEFAULT_PITCH_TWISTS, type BadIdeaProduct, type PitchPlotTwist } from '../../data/badIdeasContent';
import { getActiveEventWords } from '../../data/wordFolders';
import { computeCompetitionRanks } from '../../engine/scoring';
import type { QuestContextProps, QuestModule, RoomState } from '../../engine/types';
import { sound } from '../../engine/sound';

interface BadIdeasState {
  productsByTeam: Record<string, BadIdeaProduct>;
  twistsByTeam: Record<string, PitchPlotTwist>;
  pitchOrder?: string[]; // randomized team ID order for stage presentations
  activeTeamIndex: number;
  twistRevealed: boolean;
  pitchedTeamIds: string[];
  votes: Record<string, string>; // voterPlayerId -> targetTeamId
  votesRevealed: boolean;
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function getPitchOrder(state: BadIdeasState, room: RoomState): string[] {
  const validTeamIds = new Set(room.teams.map((t) => t.id));
  const existing = (state.pitchOrder ?? []).filter((id) => validTeamIds.has(id));
  const missing = room.teams.map((t) => t.id).filter((id) => !existing.includes(id));
  return existing.length > 0 ? [...existing, ...missing] : room.teams.map((t) => t.id);
}

function getActiveTeam(state: BadIdeasState, room: RoomState) {
  const order = getPitchOrder(state, room);
  const activeId = order[state.activeTeamIndex] ?? order[0];
  return room.teams.find((t) => t.id === activeId) ?? room.teams[0];
}

function computeBadIdeasResults(state: BadIdeasState, room: QuestContextProps['room']) {
  const sizes = room.teams.map((t) => room.players.filter((p) => p.teamId === t.id).length);
  const equalSizes = sizes.every((s) => s === sizes[0]);
  const totalPlayers = room.players.length;

  return computeCompetitionRanks(
    room.teams.map((team) => {
      const votesFor = Object.values(state.votes).filter((tid) => tid === team.id).length;
      const ownSize = room.players.filter((p) => p.teamId === team.id).length;
      const eligibleVoters = Math.max(1, totalPlayers - ownSize);
      const score = equalSizes ? votesFor : Math.round((votesFor / eligibleVoters) * 1000) / 10;
      return {
        teamId: team.id,
        rawScore: score,
        rawLabel: equalSizes ? `${votesFor} votes` : `${score}% (${votesFor}/${eligibleVoters})`,
        breakdown: {
          Votes: votesFor,
          Eligible: eligibleVoters,
        },
      };
    })
  );
}

const BadIdeasHostView: React.FC<QuestContextProps> = ({
  room,
  lineupItem,
  questState,
  updateQuestData,
  setQuestPhase,
  updateQuestState,
  completeQuest,
}) => {
  const state = questState.data as unknown as BadIdeasState;
  const pitchOrder = getPitchOrder(state, room);
  const orderedTeams = pitchOrder
    .map((id) => room.teams.find((t) => t.id === id))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));
  const activeTeam = getActiveTeam(state, room);
  const activeProduct = activeTeam ? state.productsByTeam[activeTeam.id] : null;
  const activeTwist = activeTeam ? state.twistsByTeam[activeTeam.id] : null;
  const pitchSec = Number(lineupItem.config.timeLimits?.pitch ?? 60);
  const voteSec = Number(lineupItem.config.timeLimits?.voting ?? 45);
  const voteCount = Object.keys(state.votes).length;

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

  const startPitchPhase = (idx = 0) => {
    applyAtomic(
      (prev) => {
        const s = prev as unknown as BadIdeasState;
        return {
          ...s,
          pitchOrder: getPitchOrder(s, room),
          activeTeamIndex: Math.max(0, Math.min(idx, Math.max(0, orderedTeams.length - 1))),
          twistRevealed: false,
        };
      },
      'pitch',
      pitchSec
    );
    sound.tap();
  };

  const reshufflePitchOrder = () => {
    updateQuestData((prev) => ({
      ...prev,
      pitchOrder: shuffleArray(room.teams.map((t) => t.id)),
      activeTeamIndex: 0,
      twistRevealed: false,
    }));
    sound.tap();
  };

  const triggerTwist = () => {
    updateQuestData((prev) => ({ ...prev, twistRevealed: true }));
    sound.twist();
  };

  const openVotingNow = () => {
    applyAtomic(
      (prev) => {
        const s = prev as unknown as BadIdeasState;
        const currTeam = getActiveTeam(s, room);
        const pitched = currTeam
          ? Array.from(new Set([...s.pitchedTeamIds, currTeam.id]))
          : s.pitchedTeamIds;
        return {
          ...s,
          pitchedTeamIds: pitched,
          twistRevealed: false,
        };
      },
      'voting',
      voteSec
    );
    sound.tap();
  };

  const nextTeamPitch = () => {
    const order = getPitchOrder(state, room);
    const currTeam = getActiveTeam(state, room);
    const nextIdx = state.activeTeamIndex + 1;
    const goToVoting = nextIdx >= order.length;

    applyAtomic(
      (prev) => {
        const s = prev as unknown as BadIdeasState;
        const pitched = currTeam ? Array.from(new Set([...s.pitchedTeamIds, currTeam.id])) : s.pitchedTeamIds;
        return {
          ...s,
          pitchOrder: getPitchOrder(s, room),
          pitchedTeamIds: pitched,
          activeTeamIndex: Math.min(nextIdx, Math.max(0, order.length - 1)),
          twistRevealed: false,
        };
      },
      goToVoting ? 'voting' : 'pitch',
      goToVoting ? voteSec : pitchSec
    );
    sound.tap();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl border-2 border-[#282339] bg-[#FAF0B8]">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#282339]/70">
            Phase: {questState.phase}
          </p>
          <p className="text-lg font-display font-bold">
            {questState.phase === 'prep'
              ? 'Teams are preparing their pitches privately'
              : questState.phase === 'pitch'
                ? `On stage: ${activeTeam?.name ?? '—'}`
                : `Anonymous Voting · ${voteCount}/${room.players.length} votes cast`}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {questState.phase === 'prep' && (
            <>
              <button
                type="button"
                onClick={reshufflePitchOrder}
                className="sq-btn bg-white px-3.5 py-2 text-xs"
              >
                Shuffle Queue
              </button>
              <button
                type="button"
                onClick={() => startPitchPhase(0)}
                className="sq-btn bg-[#7655B5] text-white px-4 py-2 text-sm"
              >
                <Megaphone className="w-4 h-4" />
                Start Live Pitches
              </button>
            </>
          )}
          {questState.phase === 'pitch' && (
            <>
              <button
                type="button"
                onClick={triggerTwist}
                disabled={state.twistRevealed}
                className="sq-btn bg-[#EAAE71] px-4 py-2 text-sm"
              >
                <Zap className="w-4 h-4" />
                {state.twistRevealed ? 'Plot Twist Active!' : 'Drop Plot Twist!'}
              </button>
              <button
                type="button"
                onClick={nextTeamPitch}
                className="sq-btn bg-[#7655B5] text-white px-4 py-2 text-sm"
              >
                {state.activeTeamIndex + 1 < orderedTeams.length ? 'Next Team Pitch' : 'Open Anonymous Voting'}
              </button>
              {state.activeTeamIndex + 1 < orderedTeams.length && (
                <button
                  type="button"
                  onClick={openVotingNow}
                  className="sq-btn bg-white px-3.5 py-2 text-xs"
                >
                  <Vote className="w-3.5 h-3.5" />
                  Open Voting Now
                </button>
              )}
            </>
          )}
          {questState.phase === 'voting' && (
            <>
              <button
                type="button"
                onClick={() => {
                  if (updateQuestState) {
                    updateQuestState({
                      dataUpdater: (prev) => ({ ...prev, votesRevealed: true }),
                    });
                  } else {
                    updateQuestData((prev) => ({ ...prev, votesRevealed: true }));
                  }
                  completeQuest(computeBadIdeasResults(state, room));
                }}
                className="sq-btn bg-[#7655B5] text-white px-4 py-2 text-sm"
              >
                <Award className="w-4 h-4" />
                Close Voting & Reveal Winner
              </button>
            </>
          )}
        </div>
      </div>

      {/* Active pitch cue card (Plot Twist is visible ONLY here + active team's phones) */}
      {questState.phase === 'pitch' && activeTeam && activeProduct && (
        <div className="sq-card p-5 space-y-3">
          <div className="text-xs font-bold text-[#7655B5] uppercase tracking-wider">
            On Stage ({state.activeTeamIndex + 1}/{orderedTeams.length}) · {activeTeam.name}
          </div>
          <h4 className="font-display font-extrabold text-2xl">{activeProduct.name}</h4>
          <p className="text-sm text-[#282339]/75">{activeProduct.tagline}</p>
          {state.twistRevealed ? (
            <div className="p-4 rounded-xl border-2 border-[#282339] bg-[#F8DCD6] space-y-1">
              <div className="text-xs font-bold uppercase tracking-wider text-[#B42318] flex items-center gap-1.5">
                <Zap className="w-4 h-4 shrink-0" /> Plot Twist Active!
              </div>
              <p className="text-base font-display font-extrabold text-[#282339]">
                {activeTwist?.text}
              </p>
            </div>
          ) : (
            <div className="p-3 rounded-xl border-2 border-[#282339] bg-[#FAF0B8]/60 text-sm font-bold">
              Plot twist ready — click “Drop Plot Twist!” to reveal it on the big screen.
            </div>
          )}
          {!state.twistRevealed && (
            <details className="text-xs text-[#282339]/75">
              <summary className="cursor-pointer font-bold hover:text-[#7655B5]">
                Preview queued twist before dropping
              </summary>
              <p className="mt-1.5 p-2.5 rounded-lg border border-[#282339]/25 bg-white font-medium text-[#282339]">
                {activeTwist?.text}
              </p>
            </details>
          )}
        </div>
      )}

      {/* Randomized Presentation Queue */}
      <div className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-wider text-[#282339]/65 px-1">
          Randomized Presentation Queue
        </p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {orderedTeams.map((t, idx) => {
            const prod = state.productsByTeam[t.id];
            const done = state.pitchedTeamIds.includes(t.id);
            return (
              <div
                key={t.id}
                className={`sq-card-sm p-4 space-y-1 ${idx === state.activeTeamIndex && questState.phase === 'pitch' ? 'bg-[#FAF0B8]' : ''}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-bold truncate">
                    <span className="font-mono text-xs text-[#7655B5] mr-1.5">#{idx + 1}</span>
                    {t.name}
                  </span>
                  <span className="text-xs font-bold text-[#282339]/60 shrink-0">
                    {done ? 'Pitched' : idx === state.activeTeamIndex && questState.phase === 'pitch' ? 'Live' : 'Queued'}
                  </span>
                </div>
                <p className="text-sm text-[#282339]/80 font-medium">{prod?.name}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

const BadIdeasPlayerView: React.FC<QuestContextProps> = ({
  room,
  questState,
  currentPlayer,
  updateQuestData,
}) => {
  const state = questState.data as unknown as BadIdeasState;
  const [votedLocal, setVotedLocal] = useState(false);

  useEffect(() => {
    setVotedLocal(false);
  }, [currentPlayer?.id]);

  if (!currentPlayer?.teamId) {
    return <p className="text-center p-6 text-sm">Waiting for team assignment…</p>;
  }

  const myProduct = state.productsByTeam[currentPlayer.teamId];
  const myVote = state.votes[currentPlayer.id];
  const activeTeam = getActiveTeam(state, room);

  if (questState.phase === 'prep') {
    return (
      <div className="space-y-4">
        <div className="sq-card p-6 bg-[#FAF0B8] space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-[#282339]/70">
            Your Team’s Secret Product
          </div>
          <h3 className="font-display font-extrabold text-3xl leading-tight">{myProduct?.name}</h3>
          <p className="text-base font-medium text-[#282339]/80">{myProduct?.tagline}</p>
        </div>
        <div className="sq-card-flat p-4 space-y-2 text-sm">
          <p className="font-display font-bold">Prepare in 2 minutes:</p>
          <p>1. Invent a catchy product name.</p>
          <p>2. Pick a ridiculous unique selling point.</p>
          <p>3. Get at least 3 teammates ready to pitch for 60 seconds!</p>
        </div>
      </div>
    );
  }

  if (questState.phase === 'pitch') {
    const isMyTeam = activeTeam?.id === currentPlayer.teamId;
    return (
      <div className="sq-card p-6 text-center space-y-3">
        <Megaphone className="w-10 h-10 mx-auto text-[#7655B5]" />
        <h3 className="font-display font-extrabold text-2xl">
          {isMyTeam ? 'Your team is ON STAGE!' : `Watch ${activeTeam?.name ?? 'the pitch'}!`}
        </h3>
        <p className="text-sm text-[#282339]/75">
          {isMyTeam ? 'Keep pitching smoothly even when the Plot Twist drops!' : 'Voting opens after every team pitches.'}
        </p>
        {isMyTeam && state.twistRevealed && (
          <div className="p-4 rounded-xl border-2 border-[#282339] bg-[#F8DCD6] space-y-1.5 sq-animate-pop text-left">
            <div className="text-xs font-bold uppercase tracking-wider text-[#B42318] flex items-center gap-1.5">
              <Zap className="w-4 h-4 shrink-0" /> Plot Twist Dropped!
            </div>
            <p className="font-display font-extrabold text-base text-[#282339]">
              {state.twistsByTeam[currentPlayer.teamId]?.text}
            </p>
          </div>
        )}
      </div>
    );
  }

  // Voting phase
  if (myVote || votedLocal) {
    return (
      <div className="sq-card p-6 bg-[#D9ED9D] text-center space-y-2">
        <Check className="w-10 h-10 mx-auto" />
        <h3 className="font-display font-bold text-2xl">Vote Cast Anonymously!</h3>
        <p className="text-sm text-[#282339]/80">Totals stay hidden until voting closes.</p>
      </div>
    );
  }

  const eligibleTeams = room.teams.filter((t) => t.id !== currentPlayer.teamId);

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-2xl border-2 border-[#282339] bg-[#FAF0B8]">
        <h3 className="font-display font-bold text-xl flex items-center gap-2">
          <Vote className="w-5 h-5" /> Vote for your favourite pitch
        </h3>
        <p className="text-xs text-[#282339]/80 mt-1">
          One anonymous vote per player. You cannot vote for your own team.
        </p>
      </div>

      <div className="grid gap-3">
        {eligibleTeams.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              updateQuestData((prev) => {
                const s = prev as unknown as BadIdeasState;
                if (s.votes[currentPlayer.id] || t.id === currentPlayer.teamId) return prev;
                return { ...s, votes: { ...s.votes, [currentPlayer.id]: t.id } };
              });
              setVotedLocal(true);
              sound.success();
            }}
            className="sq-btn w-full p-4 bg-white hover:bg-[#D9ED9D] justify-between text-left"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className="w-9 h-9 rounded-lg border-2 border-[#282339] flex items-center justify-center font-bold shrink-0"
                style={{ backgroundColor: t.color }}
              >
                {t.symbol}
              </span>
              <div className="min-w-0">
                <div className="font-display font-bold text-base truncate">{t.name}</div>
                <div className="text-xs font-sans text-[#282339]/70 truncate">
                  {state.productsByTeam[t.id]?.name}
                </div>
              </div>
            </div>
            <span className="text-xs font-bold text-[#7655B5]">Vote</span>
          </button>
        ))}
      </div>
    </div>
  );
};

const BadIdeasDisplayView: React.FC<QuestContextProps> = ({ room, questState }) => {
  const state = questState.data as unknown as BadIdeasState;
  const activeTeam = getActiveTeam(state, room);
  const activeProduct = activeTeam ? state.productsByTeam[activeTeam.id] : null;
  const voteCount = Object.keys(state.votes).length;

  if (questState.phase === 'prep') {
    return (
      <div className="text-center space-y-6 py-10 max-w-4xl mx-auto">
        <div className="inline-block px-5 py-2 rounded-full border-2 border-[#282339] bg-[#FAF0B8] font-display font-bold text-lg">
          Preparation Phase
        </div>
        <h2 className="text-4xl sm:text-6xl font-display font-extrabold leading-tight">
          Every team has received their absurd startup idea!
        </h2>
        <p className="text-xl text-[#282339]/75 font-medium">
          Check your phones privately. 60-second live pitches start when the clock hits zero.
        </p>
      </div>
    );
  }

  if (questState.phase === 'voting') {
    const pct = room.players.length > 0 ? Math.round((voteCount / room.players.length) * 100) : 0;
    return (
      <div className="text-center space-y-6 py-10 max-w-3xl mx-auto">
        <h2 className="text-4xl sm:text-6xl font-display font-extrabold">Vote Now on Your Phones!</h2>
        <p className="text-2xl font-mono font-bold tabular-nums">
          {voteCount} / {room.players.length} votes received ({pct}%)
        </p>
        <div className="h-7 w-full rounded-full border-2 border-[#282339] bg-white overflow-hidden">
          <div className="h-full bg-[#7655B5] transition-all duration-300" style={{ width: `${pct}%` }} />
        </div>
        <p className="text-lg text-[#282339]/70 font-medium">
          Totals stay top secret until voting closes.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 text-center py-4">
      <div className="inline-flex items-center gap-3 px-6 py-2 rounded-2xl border-2 border-[#282339] shadow-[3px_3px_0px_#282339]" style={{ backgroundColor: activeTeam?.color ?? '#FAF0B8' }}>
        <span className="font-bold text-xl">{activeTeam?.symbol}</span>
        <span className="font-display font-extrabold text-2xl">{activeTeam?.name}</span>
      </div>

      <div className="sq-card p-8 sm:p-12 bg-[#FAF0B8] space-y-4">
        <p className="text-sm font-bold uppercase tracking-widest text-[#282339]/65">Now Pitching</p>
        <h2 className="text-4xl sm:text-6xl font-display font-extrabold leading-tight">
          {activeProduct?.name}
        </h2>
        <p className="text-xl text-[#282339]/80 font-medium">{activeProduct?.tagline}</p>
      </div>

      {state.twistRevealed && (
        <div className="sq-card p-6 sm:p-8 bg-[#F8DCD6] sq-animate-pop space-y-2 border-3 border-[#282339]">
          <div className="inline-flex items-center justify-center gap-2 text-sm font-bold uppercase tracking-widest text-[#B42318]">
            <Zap className="w-5 h-5 shrink-0" /> Plot Twist Dropped!
          </div>
          <p className="font-display font-extrabold text-2xl sm:text-4xl text-[#282339] leading-tight">
            {activeTeam ? state.twistsByTeam[activeTeam.id]?.text : ''}
          </p>
        </div>
      )}
    </div>
  );
};

export const badIdeasModule: QuestModule = {
  id: 'bad-ideas-inc',
  name: 'Bad Ideas Inc.',
  shortTagline: 'Sell the unsellable. Survive the twist.',
  description: 'Teams receive ridiculous products, prepare a 60-second pitch, handle a surprise mid-pitch plot twist, and vote anonymously for their favourite performance.',
  instructions: [
    'Phase 1: Teams get 2 minutes to prep a pitch for their secret absurd product.',
    'Phase 2: Each team pitches live for 60 seconds on stage.',
    'Phase 3: Halfway through, the host drops a wild Plot Twist — keep pitching without restarting!',
    'Phase 4: Everyone votes anonymously from their phones (never for your own team).',
  ],
  categories: ['Creativity', 'Communication', 'Entrepreneurship', 'Entertainment'],
  skillsUnlocked: 'Creativity is not always about starting with a good idea. It is about finding opportunities within difficult constraints.',
  estimatedDurationMin: 12,
  minParticipants: 3,
  maxParticipants: 120,
  teamSizeRequirement: 'Minimum 3 presenters per team; all members can pitch.',
  visualIdentity: {
    pastelBg: '#FAF0B8',
    accentColor: '#7655B5',
    borderColor: '#282339',
    iconName: 'Lightbulb',
    badgeLabel: 'Quest 03',
  },
  defaultEnabled: true,
  defaultRounds: 1,
  defaultConfig: {
    timeLimits: { prep: 120, pitch: 60, voting: 45 },
  },
  defaultScoringWeights: { votes: 1 },
  phases: [
    { id: 'prep', label: 'Preparation' },
    { id: 'pitch', label: 'Live Pitches' },
    { id: 'voting', label: 'Anonymous Voting' },
  ],
  createInitialState: (room) => {
    const customWords = getActiveEventWords(room);
    const folderProducts: BadIdeaProduct[] = customWords.map((w, i) => ({
      id: `bi_wf_${i}`,
      name: w,
      tagline: 'Custom event product — pitch it like your funding depends on it.',
    }));
    const productPool = folderProducts.length > 0
      ? [...shuffleArray(folderProducts), ...shuffleArray(DEFAULT_BAD_IDEAS)]
      : shuffleArray(DEFAULT_BAD_IDEAS);
    const shuffledTwists = shuffleArray(DEFAULT_PITCH_TWISTS);
    const pitchOrder = shuffleArray(room.teams.map((t) => t.id));
    const productsByTeam: Record<string, BadIdeaProduct> = {};
    const twistsByTeam: Record<string, PitchPlotTwist> = {};
    room.teams.forEach((team, idx) => {
      productsByTeam[team.id] = productPool[idx % productPool.length];
      twistsByTeam[team.id] = shuffledTwists[idx % shuffledTwists.length];
    });
    return {
      productsByTeam,
      twistsByTeam,
      pitchOrder,
      activeTeamIndex: 0,
      twistRevealed: false,
      pitchedTeamIds: [],
      votes: {},
      votesRevealed: false,
    };
  },
  HostView: BadIdeasHostView,
  PlayerView: BadIdeasPlayerView,
  DisplayView: BadIdeasDisplayView,
};
