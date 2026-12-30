import React from 'react';
import { Award, Check, Lock, Play, Zap } from 'lucide-react';
import {
  DEFAULT_SCENARIOS,
  type PlotTwistScenario,
  type ScenarioMetrics,
} from '../../data/plotTwistContent';
import { computeCompetitionRanks } from '../../engine/scoring';
import type { QuestContextProps, QuestModule } from '../../engine/types';
import { ProgressBar } from '../../components/SharedUI';
import { sound } from '../../engine/sound';

interface TeamStrategyState {
  selectedChoiceIds: string[];
  allocationLocked: boolean;
  budgetRemaining: number;
  responsesByEventId: Record<string, string>;
  metrics: ScenarioMetrics;
  explanations: string[];
  repRotationOffset: number;
}

interface PlotTwistState {
  scenarioId: string;
  activeEventIndex: number; // -1 = initial allocation
  teamStrategies: Record<string, TeamStrategyState>;
}

function getScenario(id: string): PlotTwistScenario {
  return DEFAULT_SCENARIOS.find((s) => s.id === id) ?? DEFAULT_SCENARIOS[0];
}

function clampMetric(v: number): number {
  return Math.max(0, Math.min(100, Math.round(v)));
}

function computeSuccessScore(
  ts: TeamStrategyState,
  scn: PlotTwistScenario,
  weights: Record<string, number>
): number {
  const wBudget = weights.budget ?? scn.defaultWeights.budget;
  const wSat = weights.satisfaction ?? scn.defaultWeights.satisfaction;
  const wPart = weights.participation ?? scn.defaultWeights.participation;
  const wReady = weights.readiness ?? scn.defaultWeights.readiness;
  const wSum = Math.max(1, wBudget + wSat + wPart + wReady);

  const budgetScore = clampMetric((Math.max(0, ts.budgetRemaining) / scn.initialBudget) * 100);
  const satScore = clampMetric(ts.metrics.satisfaction);
  const partScore = clampMetric(ts.metrics.participation);
  const readyScore = clampMetric(ts.metrics.readiness);

  return Math.round(
    (budgetScore * wBudget + satScore * wSat + partScore * wPart + readyScore * wReady) / wSum
  );
}

function computePlotTwistResults(
  state: PlotTwistState,
  scn: PlotTwistScenario,
  room: QuestContextProps['room'],
  weights: Record<string, number>
) {
  return computeCompetitionRanks(
    room.teams.map((team) => {
      const ts = state.teamStrategies[team.id];
      const total = ts ? computeSuccessScore(ts, scn, weights) : 0;
      const budgetLeft = ts?.budgetRemaining ?? scn.initialBudget;
      return {
        teamId: team.id,
        rawScore: total,
        rawLabel: `${total}/100 (${scn.currencySymbol}${budgetLeft.toLocaleString()} left)`,
        tieBreakerMs: -budgetLeft, // higher remaining budget wins ties
        breakdown: {
          Score: `${total}/100`,
          Budget: `${scn.currencySymbol}${budgetLeft.toLocaleString()}`,
          Satisfaction: clampMetric(ts?.metrics.satisfaction ?? 0),
          Participation: clampMetric(ts?.metrics.participation ?? 0),
          Readiness: clampMetric(ts?.metrics.readiness ?? 0),
        },
      };
    })
  );
}

function getCurrentRepId(room: QuestContextProps['room'], teamId: string, roundOffset: number): string | null {
  const members = room.players.filter((p) => p.teamId === teamId);
  if (members.length === 0) return null;
  return members[roundOffset % members.length].id;
}

const PlotTwistHostView: React.FC<QuestContextProps> = ({
  room,
  lineupItem,
  questState,
  updateQuestData,
  setQuestPhase,
  completeQuest,
}) => {
  const state = questState.data as unknown as PlotTwistState;
  const scn = getScenario(state.scenarioId);
  const eventSec = Number(lineupItem.config.timeLimits?.event ?? 45);
  const activeEvent = state.activeEventIndex >= 0 ? scn.events[state.activeEventIndex] : null;

  const lockAllocationsAndNextEvent = () => {
    const nextIdx = state.activeEventIndex + 1;
    updateQuestData((prev) => {
      const s = prev as unknown as PlotTwistState;
      const nextStrats: Record<string, TeamStrategyState> = {};
      for (const [tid, ts] of Object.entries(s.teamStrategies)) {
        nextStrats[tid] = {
          ...ts,
          allocationLocked: true,
          repRotationOffset: ts.repRotationOffset + 1,
        };
      }
      return { ...s, activeEventIndex: nextIdx, teamStrategies: nextStrats };
    });
    setQuestPhase('event', eventSec);
    sound.twist();
  };

  const simulateAllocations = () => {
    updateQuestData((prev) => {
      const s = prev as unknown as PlotTwistState;
      const nextStrats = { ...s.teamStrategies };
      for (const team of room.teams) {
        const ts = nextStrats[team.id];
        if (!ts || ts.allocationLocked) continue;
        let rem = scn.initialBudget;
        const picked: string[] = [];
        const metrics: ScenarioMetrics = { budget: 100, satisfaction: 25, participation: 25, readiness: 25 };
        for (const ch of [...scn.choices].sort(() => Math.random() - 0.5)) {
          if (ch.cost <= rem) {
            picked.push(ch.id);
            rem -= ch.cost;
            metrics.satisfaction += ch.effects.satisfaction ?? 0;
            metrics.participation += ch.effects.participation ?? 0;
            metrics.readiness += ch.effects.readiness ?? 0;
          }
        }
        nextStrats[team.id] = {
          ...ts,
          selectedChoiceIds: picked,
          budgetRemaining: rem,
          allocationLocked: true,
          metrics,
        };
      }
      return { ...s, teamStrategies: nextStrats };
    });
    sound.success();
  };

  const simulateEventResponses = () => {
    if (!activeEvent) return;
    updateQuestData((prev) => {
      const s = prev as unknown as PlotTwistState;
      const nextStrats = { ...s.teamStrategies };
      for (const team of room.teams) {
        const ts = nextStrats[team.id];
        if (!ts || ts.responsesByEventId[activeEvent.id]) continue;
        const resp = activeEvent.responses[Math.floor(Math.random() * activeEvent.responses.length)];
        nextStrats[team.id] = applyEventResponse(ts, activeEvent.id, resp);
      }
      return { ...s, teamStrategies: nextStrats };
    });
    sound.success();
  };

  const hasMoreEvents = state.activeEventIndex + 1 < scn.events.length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl border-2 border-[#282339] bg-[#D9ED9D]">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#282339]/70">
            Scenario: {scn.title}
          </p>
          <p className="text-lg font-display font-bold">
            {activeEvent
              ? `Event ${state.activeEventIndex + 1}/${scn.events.length}: ${activeEvent.title}`
              : 'Initial Budget Allocation Phase'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {!activeEvent && room.mode === 'practice' && (
            <button type="button" onClick={simulateAllocations} className="sq-btn bg-white px-3.5 py-2 text-xs">
              <Play className="w-4 h-4" /> Simulate Allocations
            </button>
          )}
          {activeEvent && room.mode === 'practice' && (
            <button type="button" onClick={simulateEventResponses} className="sq-btn bg-white px-3.5 py-2 text-xs">
              <Play className="w-4 h-4" /> Simulate Responses
            </button>
          )}
          {hasMoreEvents ? (
            <button
              type="button"
              onClick={lockAllocationsAndNextEvent}
              className="sq-btn bg-[#EAAE71] px-4 py-2 text-sm"
            >
              <Zap className="w-4 h-4" />
              {activeEvent ? 'Reveal Next Plot Twist' : 'Lock & Drop Event 1'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => completeQuest(computePlotTwistResults(state, scn, room, lineupItem.scoringWeights))}
              className="sq-btn bg-[#7655B5] text-white px-4 py-2 text-sm"
            >
              <Award className="w-4 h-4" />
              Calculate Finale Scores
            </button>
          )}
        </div>
      </div>

      {/* Live Team Standings */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {room.teams.map((team) => {
          const ts = state.teamStrategies[team.id];
          const score = ts ? computeSuccessScore(ts, scn, lineupItem.scoringWeights) : 0;
          return (
            <div key={team.id} className="sq-card-sm p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display font-bold truncate">{team.name}</span>
                <span className="font-mono font-bold text-sm tabular-nums">{score}/100</span>
              </div>
              <ProgressBar value={score} color="#7655B5" />
              <div className="text-xs font-mono text-[#282339]/75">
                Left: {scn.currencySymbol}{(ts?.budgetRemaining ?? scn.initialBudget).toLocaleString()}
                {' · '}
                {activeEvent
                  ? ts?.responsesByEventId[activeEvent.id]
                    ? 'Responded'
                    : 'Deciding…'
                  : ts?.allocationLocked
                    ? 'Locked'
                    : 'Drafting'}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

function applyEventResponse(
  ts: TeamStrategyState,
  eventId: string,
  resp: PlotTwistScenario['events'][number]['responses'][number]
): TeamStrategyState {
  let budgetRemaining = ts.budgetRemaining - resp.cost;
  const metrics: ScenarioMetrics = { ...ts.metrics };
  const explanations = [...ts.explanations];

  for (const cons of resp.consequences) {
    const hasOk = !cons.conditionHasChoice || ts.selectedChoiceIds.includes(cons.conditionHasChoice);
    const missOk = !cons.conditionMissingChoice || !ts.selectedChoiceIds.includes(cons.conditionMissingChoice);
    if (hasOk && missOk) {
      budgetRemaining += cons.budgetDelta ?? 0;
      metrics.satisfaction += cons.metricsDelta.satisfaction ?? 0;
      metrics.participation += cons.metricsDelta.participation ?? 0;
      metrics.readiness += cons.metricsDelta.readiness ?? 0;
      explanations.push(cons.explanation);
    }
  }

  return {
    ...ts,
    budgetRemaining,
    metrics,
    explanations,
    responsesByEventId: { ...ts.responsesByEventId, [eventId]: resp.id },
  };
}

const PlotTwistPlayerView: React.FC<QuestContextProps> = ({
  room,
  questState,
  currentPlayer,
  updateQuestData,
}) => {
  const state = questState.data as unknown as PlotTwistState;
  const scn = getScenario(state.scenarioId);
  if (!currentPlayer?.teamId) {
    return <p className="text-center p-6 text-sm">Waiting for team assignment…</p>;
  }

  const teamId = currentPlayer.teamId;
  const ts = state.teamStrategies[teamId];
  const repId = getCurrentRepId(room, teamId, ts?.repRotationOffset ?? 0);
  const isRep = repId === currentPlayer.id;
  const repName = room.players.find((p) => p.id === repId)?.name ?? 'Representative';
  const activeEvent = state.activeEventIndex >= 0 ? scn.events[state.activeEventIndex] : null;

  if (!activeEvent) {
    if (ts?.allocationLocked) {
      return (
        <div className="sq-card p-6 bg-[#D9ED9D] text-center space-y-2">
          <Lock className="w-10 h-10 mx-auto" />
          <h3 className="font-display font-bold text-2xl">Budget Locked!</h3>
          <p className="text-sm font-mono font-bold">
            Remaining: {scn.currencySymbol}{ts.budgetRemaining.toLocaleString()}
          </p>
        </div>
      );
    }

    const toggleChoice = (choiceId: string) => {
      updateQuestData((prev) => {
        const s = prev as unknown as PlotTwistState;
        const curr = s.teamStrategies[teamId];
        if (!curr || curr.allocationLocked) return prev;
        const ch = scn.choices.find((c) => c.id === choiceId);
        if (!ch) return prev;
        const has = curr.selectedChoiceIds.includes(choiceId);
        if (!has && ch.cost > curr.budgetRemaining) return prev;
        const selectedChoiceIds = has
          ? curr.selectedChoiceIds.filter((x) => x !== choiceId)
          : [...curr.selectedChoiceIds, choiceId];
        const spent = selectedChoiceIds.reduce(
          (sum, id) => sum + (scn.choices.find((c) => c.id === id)?.cost ?? 0),
          0
        );
        const metrics: ScenarioMetrics = { budget: 100, satisfaction: 25, participation: 25, readiness: 25 };
        for (const id of selectedChoiceIds) {
          const item = scn.choices.find((c) => c.id === id);
          if (item) {
            metrics.satisfaction += item.effects.satisfaction ?? 0;
            metrics.participation += item.effects.participation ?? 0;
            metrics.readiness += item.effects.readiness ?? 0;
          }
        }
        return {
          ...s,
          teamStrategies: {
            ...s.teamStrategies,
            [teamId]: { ...curr, selectedChoiceIds, budgetRemaining: scn.initialBudget - spent, metrics },
          },
        };
      });
      sound.tap();
    };

    const lockAllocation = () => {
      updateQuestData((prev) => {
        const s = prev as unknown as PlotTwistState;
        const curr = s.teamStrategies[teamId];
        if (!curr || curr.allocationLocked) return prev;
        return {
          ...s,
          teamStrategies: {
            ...s.teamStrategies,
            [teamId]: { ...curr, allocationLocked: true },
          },
        };
      });
      sound.success();
    };

    return (
      <div className="space-y-4">
        <div className="p-4 rounded-2xl border-2 border-[#282339] bg-[#D9ED9D]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase">{scn.title}</span>
            <span className="font-mono font-bold text-sm tabular-nums">
              {scn.currencySymbol}{ts.budgetRemaining.toLocaleString()} left
            </span>
          </div>
          <p className="text-xs text-[#282339]/80 mt-1">
            Rotating Rep to lock final choice: <strong>{isRep ? 'YOU!' : repName}</strong>
          </p>
        </div>

        <div className="grid gap-2.5">
          {scn.choices.map((ch) => {
            const picked = ts.selectedChoiceIds.includes(ch.id);
            const cantAfford = !picked && ch.cost > ts.budgetRemaining;
            return (
              <button
                key={ch.id}
                type="button"
                disabled={cantAfford}
                onClick={() => toggleChoice(ch.id)}
                className={`p-3.5 rounded-xl border-2 border-[#282339] text-left transition-all ${
                  picked ? 'bg-[#D9ED9D] shadow-[3px_3px_0px_#282339]' : cantAfford ? 'bg-[#F3F1F7] opacity-55' : 'bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-bold text-sm">{ch.name}</span>
                  <span className="font-mono text-xs font-bold tabular-nums">
                    {scn.currencySymbol}{ch.cost.toLocaleString()}
                  </span>
                </div>
                <p className="text-xs text-[#282339]/75 mt-1">{ch.description}</p>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={lockAllocation}
          className="sq-btn w-full bg-[#7655B5] text-white py-3.5 text-base"
        >
          <Lock className="w-4 h-4" />
          Confirm & Lock Team Budget
        </button>
      </div>
    );
  }

  // Event response phase
  const alreadyPicked = ts.responsesByEventId[activeEvent.id];
  if (alreadyPicked) {
    return (
      <div className="sq-card p-6 bg-[#D9ED9D] text-center space-y-2">
        <Check className="w-10 h-10 mx-auto" />
        <h3 className="font-display font-bold text-2xl">Response Locked!</h3>
        <p className="text-sm text-[#282339]/80">Watch the projector to see the consequences unfold.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="sq-card p-4 bg-[#EAAE71] space-y-1">
        <p className="text-xs font-bold uppercase tracking-wider">Plot Twist Event!</p>
        <h3 className="font-display font-extrabold text-2xl">{activeEvent.title}</h3>
        <p className="text-sm font-medium">{activeEvent.headline}</p>
      </div>

      <div className="grid gap-3">
        {activeEvent.responses.map((resp) => (
          <button
            key={resp.id}
            type="button"
            onClick={() => {
              updateQuestData((prev) => {
                const s = prev as unknown as PlotTwistState;
                const curr = s.teamStrategies[teamId];
                if (!curr || curr.responsesByEventId[activeEvent.id]) return prev;
                return {
                  ...s,
                  teamStrategies: {
                    ...s.teamStrategies,
                    [teamId]: applyEventResponse(curr, activeEvent.id, resp),
                  },
                };
              });
              sound.success();
            }}
            className="sq-btn w-full bg-white hover:bg-[#D9ED9D] p-4 flex-col items-start text-left whitespace-normal"
          >
            <div className="w-full flex items-center justify-between gap-2">
              <span className="font-display font-bold text-base">{resp.label}</span>
              <span className="font-mono text-xs font-bold shrink-0">
                {resp.cost > 0 ? `-${scn.currencySymbol}${resp.cost.toLocaleString()}` : 'Free'}
              </span>
            </div>
            <p className="text-xs font-sans font-normal text-[#282339]/75">{resp.description}</p>
          </button>
        ))}
      </div>
    </div>
  );
};

const PlotTwistDisplayView: React.FC<QuestContextProps> = ({ room, lineupItem, questState }) => {
  const state = questState.data as unknown as PlotTwistState;
  const scn = getScenario(state.scenarioId);
  const activeEvent = state.activeEventIndex >= 0 ? scn.events[state.activeEventIndex] : null;

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className={`sq-card p-6 sm:p-8 text-center space-y-2 ${activeEvent ? 'bg-[#EAAE71]' : 'bg-[#D9ED9D]'}`}>
        <p className="text-xs font-bold uppercase tracking-widest text-[#282339]/70">
          {activeEvent ? `Plot Twist Event ${state.activeEventIndex + 1} of ${scn.events.length}` : scn.title}
        </p>
        <h2 className="text-3xl sm:text-5xl font-display font-extrabold leading-tight">
          {activeEvent ? activeEvent.title : `Budget: ${scn.currencySymbol}${scn.initialBudget.toLocaleString()}`}
        </h2>
        <p className="text-lg font-medium text-[#282339]/85 max-w-3xl mx-auto">
          {activeEvent ? activeEvent.headline : scn.subtitle}
        </p>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {room.teams.map((team) => {
          const ts = state.teamStrategies[team.id];
          const score = ts ? computeSuccessScore(ts, scn, lineupItem.scoringWeights) : 0;
          const latestExp = ts?.explanations[ts.explanations.length - 1];
          return (
            <div key={team.id} className="sq-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-8 h-8 rounded-lg border-2 border-[#282339] flex items-center justify-center font-bold text-sm shrink-0"
                    style={{ backgroundColor: team.color }}
                  >
                    {team.symbol}
                  </span>
                  <span className="font-display font-bold text-xl truncate">{team.name}</span>
                </div>
                <span className="font-mono font-extrabold text-xl tabular-nums">{score}</span>
              </div>
              <ProgressBar value={score} color="#7655B5" height="h-4" />
              <div className="text-xs font-mono font-bold text-[#282339]/75">
                Budget left: {scn.currencySymbol}{(ts?.budgetRemaining ?? scn.initialBudget).toLocaleString()}
              </div>
              {latestExp && (
                <p className="text-xs text-[#282339]/80 font-medium leading-snug">{latestExp}</p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const plotTwistModule: QuestModule = {
  id: 'the-plot-twist',
  name: 'The Plot Twist',
  shortTagline: 'Plan smart. Pivot faster.',
  description: 'The grand finale strategy simulator! Teams allocate a fixed budget, face unexpected plot twist events, and are scored deterministically on four weighted metrics.',
  instructions: [
    'Allocate your starting budget wisely — no spending beyond available funds.',
    'Scoring weights are transparent: Budget Management, Audience Satisfaction, Expected Participation, and Event Readiness.',
    'As plot twist events drop, your rotating team representative confirms the team response.',
    'Earlier decisions unlock bonuses or penalties automatically — no subjective judging!',
  ],
  categories: ['Strategy', 'Leadership', 'Entrepreneurship', 'Problem-solving'],
  skillsUnlocked: 'Good strategy is not just about making the perfect initial plan. It is about adapting when circumstances change.',
  estimatedDurationMin: 12,
  minParticipants: 4,
  maxParticipants: 120,
  teamSizeRequirement: 'Rotating temporary representative per phase.',
  visualIdentity: {
    pastelBg: '#D9ED9D',
    accentColor: '#7655B5',
    borderColor: '#282339',
    iconName: 'Zap',
    badgeLabel: 'Quest 05',
  },
  defaultEnabled: true,
  defaultRounds: 3,
  defaultConfig: {
    timeLimits: { allocation: 120, event: 45 },
    scenarioId: 'scn-college-fest',
  },
  defaultScoringWeights: { budget: 20, satisfaction: 30, participation: 25, readiness: 25 },
  phases: [
    { id: 'allocation', label: 'Budget Allocation' },
    { id: 'event', label: 'Plot Twist Events' },
  ],
  createInitialState: (room, item) => {
    const scenarioId = String(item.config.scenarioId ?? 'scn-college-fest');
    const scn = getScenario(scenarioId);
    const teamStrategies: Record<string, TeamStrategyState> = {};
    for (const team of room.teams) {
      teamStrategies[team.id] = {
        selectedChoiceIds: [],
        allocationLocked: false,
        budgetRemaining: scn.initialBudget,
        responsesByEventId: {},
        metrics: { budget: 100, satisfaction: 25, participation: 25, readiness: 25 },
        explanations: [],
        repRotationOffset: 0,
      };
    }
    return {
      scenarioId: scn.id,
      activeEventIndex: -1,
      teamStrategies,
    };
  },
  HostView: PlotTwistHostView,
  PlayerView: PlotTwistPlayerView,
  DisplayView: PlotTwistDisplayView,
};
