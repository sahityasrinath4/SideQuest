import React, { useState } from 'react';
import { Award, Check, Megaphone, Play, Vote, Zap } from 'lucide-react';
import { DEFAULT_BAD_IDEAS, DEFAULT_PITCH_TWISTS, type BadIdeaProduct, type PitchPlotTwist } from '../../data/badIdeasContent';
import { computeCompetitionRanks } from '../../engine/scoring';
import type { QuestContextProps, QuestModule } from '../../engine/types';
import { sound } from '../../engine/sound';

interface BadIdeasState {
  productsByTeam: Record<string, BadIdeaProduct>;
  twistsByTeam: Record<string, PitchPlotTwist>;
  activeTeamIndex: number;
  twistRevealed: boolean;
  pitchedTeamIds: string[];
  votes: Record<string, string>; // voterPlayerId -> targetTeamId
  votesRevealed: boolean;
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
  completeQuest,
}) => {
  const state = questState.data as unknown as BadIdeasState;
  const activeTeam = room.teams[state.activeTeamIndex];
  const activeProduct = activeTeam ? state.productsByTeam[activeTeam.id] : null;
  const activeTwist = activeTeam ? state.twistsByTeam[activeTeam.id] : null;
  const pitchSec = Number(lineupItem.config.timeLimits?.pitch ?? 60);
  const voteSec = Number(lineupItem.config.timeLimits?.voting ?? 45);
  const voteCount = Object.keys(state.votes).length;

  const startPitchPhase = (idx = 0) => {
    updateQuestData((prev) => ({
      ...prev,
      activeTeamIndex: idx,
      twistRevealed: false,
    }));
    setQuestPhase('pitch', pitchSec);
    sound.tap();
  };

  const triggerTwist = () => {
    updateQuestData((prev) => ({ ...prev, twistRevealed: true }));
    sound.twist();
  };

  const nextTeamPitch = () => {
    const currTeam = room.teams[state.activeTeamIndex];
    const nextIdx = state.activeTeamIndex + 1;
    updateQuestData((prev) => {
      const s = prev as unknown as BadIdeasState;
      const pitched = currTeam ? Array.from(new Set([...s.pitchedTeamIds, currTeam.id])) : s.pitchedTeamIds;
      return {
        ...s,
        pitchedTeamIds: pitched,
        activeTeamIndex: Math.min(nextIdx, room.teams.length - 1),
        twistRevealed: false,
      };
    });
    if (nextIdx >= room.teams.length) {
      setQuestPhase('voting', voteSec);
    } else {
      setQuestPhase('pitch', pitchSec);
    }
    sound.tap();
  };

  const simulateVotes = () => {
    updateQuestData((prev) => {
      const s = prev as unknown as BadIdeasState;
      const votes = { ...s.votes };
      for (const p of room.players) {
        if (votes[p.id]) continue;
        const eligible = room.teams.filter((t) => t.id !== p.teamId);
        if (eligible.length > 0) {
          votes[p.id] = eligible[Math.floor(Math.random() * eligible.length)].id;
        }
      }
      return { ...s, votes };
    });
    sound.success();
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
            <button
              type="button"
              onClick={() => startPitchPhase(0)}
              className="sq-btn bg-[#7655B5] text-white px-4 py-2 text-sm"
            >
              <Megaphone className="w-4 h-4" />
              Start Live Pitches
            </button>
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
                {state.activeTeamIndex + 1 < room.teams.length ? 'Next Team Pitch' : 'Open Anonymous Voting'}
              </button>
            </>
          )}
          {questState.phase === 'voting' && (
            <>
              {room.mode === 'practice' && (
                <button
                  type="button"
                  onClick={simulateVotes}
                  className="sq-btn bg-white px-3.5 py-2 text-xs"
                >
                  <Play className="w-4 h-4" /> Simulate Votes
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  updateQuestData((prev) => ({ ...prev, votesRevealed: true }));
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

      {/* Active pitch cue card */}
      {questState.phase === 'pitch' && activeTeam && activeProduct && (
        <div className="sq-card p-5 space-y-3">
          <div className="text-xs font-bold text-[#7655B5] uppercase tracking-wider">
            On Stage ({state.activeTeamIndex + 1}/{room.teams.length}) · {activeTeam.name}
          </div>
          <h4 className="font-display font-extrabold text-2xl">{activeProduct.name}</h4>
          <p className="text-sm text-[#282339]/75">{activeProduct.tagline}</p>
          <div className="p-3 rounded-xl border-2 border-[#282339] bg-[#F8DCD6]/60 text-sm">
            <span className="font-bold">Queued Plot Twist: </span>
            {activeTwist?.text}
          </div>
        </div>
      )}

      {/* Team lineup overview */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {room.teams.map((t, idx) => {
          const prod = state.productsByTeam[t.id];
          const done = state.pitchedTeamIds.includes(t.id);
          return (
            <div key={t.id} className={`sq-card-sm p-4 space-y-1 ${idx === state.activeTeamIndex && questState.phase === 'pitch' ? 'bg-[#FAF0B8]' : ''}`}>
              <div className="flex items-center justify-between">
                <span className="font-display font-bold">{t.name}</span>
                <span className="text-xs font-bold text-[#282339]/60">{done ? 'Pitched' : idx === state.activeTeamIndex && questState.phase === 'pitch' ? 'Live' : 'Queued'}</span>
              </div>
              <p className="text-sm text-[#282339]/80 font-medium">{prod?.name}</p>
            </div>
          );
        })}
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

  if (!currentPlayer?.teamId) {
    return <p className="text-center p-6 text-sm">Waiting for team assignment…</p>;
  }

  const myProduct = state.productsByTeam[currentPlayer.teamId];
  const myVote = state.votes[currentPlayer.id];
  const activeTeam = room.teams[state.activeTeamIndex];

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
          <div className="p-4 rounded-xl border-2 border-[#282339] bg-[#EAAE71] font-display font-extrabold text-lg sq-animate-pop">
            TWIST: {state.twistsByTeam[currentPlayer.teamId]?.text}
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
  const activeTeam = room.teams[state.activeTeamIndex];
  const activeProduct = activeTeam ? state.productsByTeam[activeTeam.id] : null;
  const activeTwist = activeTeam ? state.twistsByTeam[activeTeam.id] : null;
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
        <div className="sq-card p-7 bg-[#EAAE71] sq-animate-pop space-y-2">
          <p className="font-display font-extrabold text-lg uppercase tracking-wider flex items-center justify-center gap-2">
            <Zap className="w-6 h-6" /> Plot Twist! Keep Pitching!
          </p>
          <p className="font-display font-extrabold text-3xl sm:text-5xl leading-tight">
            {activeTwist?.text}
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
  minParticipants: 4,
  maxParticipants: 120,
  teamSizeRequirement: 'At least 3 presenters per team recommended.',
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
    const shuffledProducts = [...DEFAULT_BAD_IDEAS].sort(() => Math.random() - 0.5);
    const shuffledTwists = [...DEFAULT_PITCH_TWISTS].sort(() => Math.random() - 0.5);
    const productsByTeam: Record<string, BadIdeaProduct> = {};
    const twistsByTeam: Record<string, PitchPlotTwist> = {};
    room.teams.forEach((team, idx) => {
      productsByTeam[team.id] = shuffledProducts[idx % shuffledProducts.length];
      twistsByTeam[team.id] = shuffledTwists[idx % shuffledTwists.length];
    });
    return {
      productsByTeam,
      twistsByTeam,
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
