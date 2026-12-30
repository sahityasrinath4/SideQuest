import React, { useState } from 'react';
import { Award, Check, Eye, ChevronRight, Lock, MessageSquare, Pencil } from 'lucide-react';
import { DEFAULT_TRANSMISSION_PROMPTS, type TransmissionPrompt } from '../../data/transmissionContent';
import { computeCompetitionRanks } from '../../engine/scoring';
import type { QuestContextProps, QuestModule } from '../../engine/types';
import { DrawingCanvas, ProgressBar } from '../../components/SharedUI';
import { sound } from '../../engine/sound';

interface ChainStep {
  stepIndex: number;
  playerId: string;
  playerName: string;
  mode: 'verbal' | 'text' | 'draw';
  content: string; // text or JPEG dataUrl
  submittedAt: number;
}

interface TeamChain {
  prompt: TransmissionPrompt;
  playerIds: string[];
  currentStepIndex: number;
  steps: ChainStep[];
  completed: boolean;
  retainedElementIndices: number[];
}

interface TransmissionState {
  activeTeamIndex: number;
  chains: Record<string, TeamChain>;
  revealTeamId: string | null;
  revealStepCount: number;
}

function getStepMode(idx: number, total: number): 'verbal' | 'text' | 'draw' {
  if (idx === 0) return 'verbal';
  if (idx === total - 1) return 'text'; // always end on typed description!
  return idx % 2 === 1 ? 'text' : 'draw';
}

function computeTransmissionResults(state: TransmissionState, room: QuestContextProps['room']) {
  return computeCompetitionRanks(
    room.teams.map((team) => {
      const chain = state.chains[team.id];
      const totalEl = chain?.prompt.elements.length || 1;
      const retained = chain?.retainedElementIndices.length ?? 0;
      const pct = Math.round((retained / totalEl) * 100);
      return {
        teamId: team.id,
        rawScore: pct,
        rawLabel: `${pct}% (${retained}/${totalEl} elements)`,
        breakdown: {
          Retained: `${retained}/${totalEl}`,
          Accuracy: `${pct}%`,
        },
      };
    })
  );
}

const TransmissionHostView: React.FC<QuestContextProps> = ({
  room,
  lineupItem,
  questState,
  updateQuestData,
  setQuestPhase,
  completeQuest,
}) => {
  const state = questState.data as unknown as TransmissionState;
  const activeTeam = room.teams[state.activeTeamIndex];
  const activeChain = activeTeam ? state.chains[activeTeam.id] : null;
  const stepSec = Number(lineupItem.config.timeLimits?.step ?? 45);

  const simulateNextStep = () => {
    if (!activeTeam || !activeChain || activeChain.completed) return;
    const idx = activeChain.currentStepIndex;
    const total = activeChain.playerIds.length;
    const pid = activeChain.playerIds[idx];
    const pName = room.players.find((p) => p.id === pid)?.name ?? `Player ${idx + 1}`;
    const mode = getStepMode(idx, total);

    const sampleContent =
      mode === 'verbal'
        ? 'Described verbally to teammate!'
        : mode === 'draw'
          ? makeSimpleSketchDataUrl(activeChain.prompt.elements[0] ?? 'Sketch')
          : idx === total - 1
            ? `Final guess: ${activeChain.prompt.elements.slice(0, 3).join(', ')} in a wild scene!`
            : `Understood: ${activeChain.prompt.elements.slice(0, 4).join(' + ')}`;

    updateQuestData((prev) => {
      const s = prev as unknown as TransmissionState;
      const ch = s.chains[activeTeam.id];
      if (!ch || ch.completed) return prev;
      const nextStep: ChainStep = {
        stepIndex: idx,
        playerId: pid,
        playerName: pName,
        mode,
        content: sampleContent,
        submittedAt: Date.now(),
      };
      const done = idx + 1 >= total;
      return {
        ...s,
        chains: {
          ...s.chains,
          [activeTeam.id]: {
            ...ch,
            steps: [...ch.steps, nextStep],
            currentStepIndex: done ? idx : idx + 1,
            completed: done,
          },
        },
      };
    });
    sound.tap();
  };

  const triggerReveal = (teamId: string) => {
    updateQuestData((prev) => ({
      ...prev,
      revealTeamId: teamId,
      revealStepCount: 0,
    }));
    setQuestPhase('reveal', null);
    sound.twist();
  };

  const toggleElement = (teamId: string, elIdx: number) => {
    updateQuestData((prev) => {
      const s = prev as unknown as TransmissionState;
      const ch = s.chains[teamId];
      if (!ch) return prev;
      const has = ch.retainedElementIndices.includes(elIdx);
      const next = has
        ? ch.retainedElementIndices.filter((x) => x !== elIdx)
        : [...ch.retainedElementIndices, elIdx];
      return { ...s, chains: { ...s.chains, [teamId]: { ...ch, retainedElementIndices: next } } };
    });
    sound.tap();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl border-2 border-[#282339] bg-[#E6DBFA]">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#282339]/70">
            Phase: {questState.phase} · Active Team: {activeTeam?.name}
          </p>
          <p className="text-lg font-display font-bold">
            {activeChain?.completed
              ? 'Chain complete! Ready for the step-by-step reveal.'
              : `Step ${(activeChain?.currentStepIndex ?? 0) + 1} of ${activeChain?.playerIds.length ?? 0}`}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {!activeChain?.completed && room.mode === 'practice' && (
            <button
              type="button"
              onClick={simulateNextStep}
              className="sq-btn bg-white px-3.5 py-2 text-xs"
            >
              Simulate Step
            </button>
          )}
          {activeTeam && activeChain?.completed && (
            <button
              type="button"
              onClick={() => triggerReveal(activeTeam.id)}
              className="sq-btn bg-[#D9ED9D] px-4 py-2 text-sm"
            >
              <Eye className="w-4 h-4" /> Open Reveal
            </button>
          )}
          {questState.phase === 'reveal' && state.revealTeamId && (
            <button
              type="button"
              onClick={() => {
                updateQuestData((prev) => {
                  const s = prev as unknown as TransmissionState;
                  const ch = s.chains[s.revealTeamId!];
                  return {
                    ...s,
                    revealStepCount: Math.min((s.revealStepCount ?? 0) + 1, (ch?.steps.length ?? 0) + 1),
                  };
                });
                sound.tap();
              }}
              className="sq-btn bg-[#EAAE71] px-4 py-2 text-sm"
            >
              Reveal Next Step <ChevronRight className="w-4 h-4" />
            </button>
          )}
          {state.activeTeamIndex + 1 < room.teams.length && (
            <button
              type="button"
              onClick={() => {
                updateQuestData((prev) => ({
                  ...prev,
                  activeTeamIndex: state.activeTeamIndex + 1,
                  revealTeamId: null,
                  revealStepCount: 0,
                }));
                setQuestPhase('chain', stepSec);
              }}
              className="sq-btn bg-white px-3.5 py-2 text-xs"
            >
              Next Team
            </button>
          )}
          <button
            type="button"
            onClick={() => completeQuest(computeTransmissionResults(state, room))}
            className="sq-btn bg-[#7655B5] text-white px-4 py-2 text-sm"
          >
            <Award className="w-4 h-4" /> Finalize Scores
          </button>
        </div>
      </div>

      {/* Host scoring checklist for retained key elements */}
      {activeTeam && activeChain && (
        <div className="sq-card p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-display font-bold text-base">
              Key Elements Checklist — {activeTeam.name}
            </h4>
            <span className="font-mono text-xs font-bold">
              {activeChain.retainedElementIndices.length}/{activeChain.prompt.elements.length} retained
            </span>
          </div>
          <p className="text-xs text-[#282339]/75">Original prompt: “{activeChain.prompt.text}”</p>
          <div className="flex flex-wrap gap-2">
            {activeChain.prompt.elements.map((el, i) => {
              const checked = activeChain.retainedElementIndices.includes(i);
              return (
                <button
                  key={el}
                  type="button"
                  onClick={() => toggleElement(activeTeam.id, i)}
                  className={`sq-btn px-3 py-1.5 text-xs ${checked ? 'bg-[#D9ED9D]' : 'bg-white'}`}
                >
                  {checked && <Check className="w-3.5 h-3.5" />}
                  {el}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

const TransmissionPlayerView: React.FC<QuestContextProps> = ({
  room,
  lineupItem,
  questState,
  currentPlayer,
  updateQuestData,
  setQuestPhase,
}) => {
  const state = questState.data as unknown as TransmissionState;
  const [textInput, setTextInput] = useState('');
  const stepSec = Number(lineupItem.config.timeLimits?.step ?? 45);

  if (!currentPlayer?.teamId) {
    return <p className="text-center p-6 text-sm">Waiting for team assignment…</p>;
  }

  const activeTeam = room.teams[state.activeTeamIndex];
  const chain = activeTeam ? state.chains[activeTeam.id] : null;
  const isMyTeam = activeTeam?.id === currentPlayer.teamId;
  const activePid = chain && !chain.completed ? chain.playerIds[chain.currentStepIndex] : null;
  const isMyTurn = isMyTeam && activePid === currentPlayer.id;

  if (!isMyTurn) {
    return (
      <div className="sq-card p-6 text-center space-y-3 bg-[#E6DBFA]/50">
        <Lock className="w-10 h-10 mx-auto text-[#7655B5]" />
        <h3 className="font-display font-bold text-2xl">
          {!isMyTeam ? `Watch ${activeTeam?.name} on stage!` : 'Hold tight — keep your eyes off neighboring phones!'}
        </h3>
        <p className="text-sm text-[#282339]/75">
          {isMyTeam
            ? 'Your turn in the communication chain will light up automatically.'
            : 'Wait for the hilarious step-by-step reveal!'}
        </p>
      </div>
    );
  }

  const idx = chain!.currentStepIndex;
  const total = chain!.playerIds.length;
  const mode = getStepMode(idx, total);
  const prevStep = idx > 0 ? chain!.steps[idx - 1] : null;

  const submitStep = (content: string) => {
    const clean = content.trim();
    if (!clean) return;
    updateQuestData((prev) => {
      const s = prev as unknown as TransmissionState;
      const ch = s.chains[activeTeam!.id];
      if (!ch || ch.completed || ch.playerIds[ch.currentStepIndex] !== currentPlayer.id) return prev;
      const done = ch.currentStepIndex + 1 >= ch.playerIds.length;
      return {
        ...s,
        chains: {
          ...s.chains,
          [activeTeam!.id]: {
            ...ch,
            steps: [
              ...ch.steps,
              {
                stepIndex: ch.currentStepIndex,
                playerId: currentPlayer.id,
                playerName: currentPlayer.name,
                mode,
                content: clean,
                submittedAt: Date.now(),
              },
            ],
            currentStepIndex: done ? ch.currentStepIndex : ch.currentStepIndex + 1,
            completed: done,
          },
        },
      };
    });
    setTextInput('');
    setQuestPhase('chain', stepSec);
    sound.success();
  };

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-2xl border-2 border-[#282339] bg-[#E6DBFA]">
        <div className="text-xs font-bold uppercase tracking-wider text-[#282339]/70">
          Your Turn · Step {idx + 1} of {total}
        </div>
        <h3 className="font-display font-extrabold text-xl mt-0.5 flex items-center gap-2">
          {mode === 'draw' ? <Pencil className="w-5 h-5" /> : <MessageSquare className="w-5 h-5" />}
          {mode === 'verbal'
            ? 'Read secretly & describe verbally to the next player'
            : mode === 'draw'
              ? 'Draw what you read below!'
              : idx === 1
                ? 'Type what your teammate described!'
                : 'Type what you see in this drawing!'}
        </h3>
      </div>

      {/* Strict privacy: only show immediate previous step (or original prompt ONLY to Player 1) */}
      {mode === 'verbal' && (
        <div className="sq-card p-5 bg-[#FAF0B8] space-y-4">
          <p className="font-display font-bold text-xl leading-snug">{chain!.prompt.text}</p>
          <button
            type="button"
            onClick={() => submitStep('Described verbally to teammate')}
            className="sq-btn w-full bg-[#7655B5] text-white py-3.5 text-base"
          >
            Done Describing — Pass to Player 2
          </button>
        </div>
      )}

      {mode === 'draw' && (
        <div className="space-y-3">
          {prevStep && (
            <div className="sq-card-flat p-4 bg-[#FAF0B8]">
              <p className="text-xs font-bold text-[#282339]/60 mb-1">Clue from previous teammate:</p>
              <p className="font-display font-bold text-lg">{prevStep.content}</p>
            </div>
          )}
          <DrawingCanvas onSubmit={(url) => submitStep(url)} />
        </div>
      )}

      {mode === 'text' && (
        <div className="space-y-3">
          {prevStep && prevStep.mode === 'draw' && (
            <div className="rounded-2xl border-2 border-[#282339] overflow-hidden bg-white">
              <img
                src={prevStep.content}
                alt="Previous teammate sketch"
                className="w-full aspect-[7/5] object-contain"
                referrerPolicy="no-referrer"
              />
            </div>
          )}
          <textarea
            rows={3}
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder="Describe everything you saw/heard in detail…"
            className="sq-input"
          />
          <button
            type="button"
            onClick={() => submitStep(textInput)}
            disabled={!textInput.trim()}
            className="sq-btn w-full bg-[#7655B5] text-white py-3.5 text-base"
          >
            Submit Description
          </button>
        </div>
      )}
    </div>
  );
};

const TransmissionDisplayView: React.FC<QuestContextProps> = ({ room, questState }) => {
  const state = questState.data as unknown as TransmissionState;
  const activeTeam = room.teams[state.activeTeamIndex];
  const revealTeam = state.revealTeamId ? room.teams.find((t) => t.id === state.revealTeamId) : null;
  const revealChain = revealTeam ? state.chains[revealTeam.id] : null;
  const activeChain = activeTeam ? state.chains[activeTeam.id] : null;

  if (questState.phase === 'reveal' && revealTeam && revealChain) {
    const shownSteps = revealChain.steps.slice(0, Math.max(0, state.revealStepCount));
    return (
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="text-center space-y-2">
          <p className="text-sm font-bold uppercase tracking-widest text-[#7655B5]">
            The Reveal · {revealTeam.name}
          </p>
          <div className="sq-card p-6 bg-[#FAF0B8]">
            <p className="text-xs font-bold uppercase tracking-wider text-[#282339]/60 mb-1">
              Original Prompt
            </p>
            <h2 className="text-2xl sm:text-4xl font-display font-extrabold leading-tight">
              “{revealChain.prompt.text}”
            </h2>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {shownSteps.map((st) => (
            <div key={st.stepIndex} className="sq-card p-4 space-y-2 sq-animate-pop">
              <div className="text-xs font-bold text-[#7655B5] uppercase">
                Step {st.stepIndex + 1} · {st.playerName} ({st.mode})
              </div>
              {st.mode === 'draw' ? (
                <img
                  src={st.content}
                  alt={`Drawing by ${st.playerName}`}
                  className="w-full aspect-[7/5] rounded-lg border-2 border-[#282339] object-contain bg-white"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <p className="font-display font-bold text-lg">{st.content}</p>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // During active play, hide all drawings & descriptions to prevent cheating
  const completedCount = activeChain?.steps.length ?? 0;
  const totalCount = activeChain?.playerIds.length ?? 1;

  return (
    <div className="max-w-3xl mx-auto text-center py-10 space-y-6">
      <div className="inline-flex items-center gap-3 px-6 py-2 rounded-2xl border-2 border-[#282339]" style={{ backgroundColor: activeTeam?.color ?? '#E6DBFA' }}>
        <span className="font-bold text-xl">{activeTeam?.symbol}</span>
        <span className="font-display font-extrabold text-2xl">{activeTeam?.name}</span>
      </div>
      <h2 className="text-4xl sm:text-6xl font-display font-extrabold leading-tight">
        {activeChain?.completed
          ? 'Transmission Complete!'
          : `Step ${completedCount + 1} of ${totalCount} in progress…`}
      </h2>
      <ProgressBar value={completedCount} max={totalCount} color="#7655B5" height="h-6" />
      <p className="text-lg text-[#282339]/75 font-medium">
        Drawings and descriptions stay hidden until the chain finishes!
      </p>
    </div>
  );
};

function makeSimpleSketchDataUrl(label: string): string {
  const c = document.createElement('canvas');
  c.width = 420;
  c.height = 300;
  const ctx = c.getContext('2d');
  if (!ctx) return '';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, 420, 300);
  ctx.strokeStyle = '#282339';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, 384, 264);
  ctx.fillStyle = '#E6DBFA';
  ctx.beginPath();
  ctx.arc(210, 140, 68, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#282339';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Sketch: ${label}`, 210, 150);
  return c.toDataURL('image/jpeg', 0.65);
}

export const lostInTransmissionModule: QuestModule = {
  id: 'lost-in-transmission',
  name: 'Lost in Transmission',
  shortTagline: 'Say it. Draw it. Watch it mutate.',
  description: 'A hilarious telephone chain alternating verbal clues, typed descriptions, and touch-canvas sketches. Each step sees ONLY the immediately preceding clue!',
  instructions: [
    'Teams perform one at a time in a strict ordered chain.',
    'Player 1 secretly sees the original prompt and describes it verbally to Player 2.',
    'Subsequent players alternate typing and drawing — always ending on a typed description.',
    'Scoring: Host checks how many original key elements survived into the final message.',
  ],
  categories: ['Communication', 'Creativity', 'Entertainment'],
  skillsUnlocked: 'Communication is not about what we intended to convey. It is about what the other person actually understood.',
  estimatedDurationMin: 12,
  minParticipants: 3,
  maxParticipants: 120,
  teamSizeRequirement: 'Final step automatically switches to typed description for any team size.',
  visualIdentity: {
    pastelBg: '#E6DBFA',
    accentColor: '#7655B5',
    borderColor: '#282339',
    iconName: 'MessageSquare',
    badgeLabel: 'Quest 04',
  },
  defaultEnabled: true,
  defaultRounds: 1,
  defaultConfig: {
    timeLimits: { step: 45 },
  },
  defaultScoringWeights: { retainedElements: 1 },
  phases: [
    { id: 'chain', label: 'Active Chain' },
    { id: 'reveal', label: 'Step-by-Step Reveal' },
  ],
  createInitialState: (room) => {
    const shuffled = [...DEFAULT_TRANSMISSION_PROMPTS].sort(() => Math.random() - 0.5);
    const chains: Record<string, TeamChain> = {};
    room.teams.forEach((team, idx) => {
      const members = room.players.filter((p) => p.teamId === team.id);
      chains[team.id] = {
        prompt: shuffled[idx % shuffled.length],
        playerIds: members.map((m) => m.id),
        currentStepIndex: 0,
        steps: [],
        completed: members.length === 0,
        retainedElementIndices: [],
      };
    });
    return {
      activeTeamIndex: 0,
      chains,
      revealTeamId: null,
      revealStepCount: 0,
    };
  },
  HostView: TransmissionHostView,
  PlayerView: TransmissionPlayerView,
  DisplayView: TransmissionDisplayView,
};
