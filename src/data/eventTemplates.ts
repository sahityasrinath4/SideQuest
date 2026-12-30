import type { EventTemplate } from '../engine/types';
import { DEFAULT_SCORING_SETTINGS } from '../engine/scoring';

const NOW = 1735545600000;

export const BUILT_IN_TEMPLATES: EventTemplate[] = [
  {
    id: 'tpl-college-fest',
    name: 'College Fest Edition',
    description: 'The complete high-energy five-quest SIDEQUEST lineup for auditoriums and college festivals.',
    isBuiltIn: true,
    scoringSettings: { ...DEFAULT_SCORING_SETTINGS },
    createdAt: NOW,
    updatedAt: NOW,
    lineup: [
      {
        questId: 'find-your-fit',
        rounds: 1,
        config: { timeLimits: { select: 60, challenge: 90 } },
        scoringWeights: { accuracy: 1, speedTieBreaker: 1 },
      },
      {
        questId: 'colour-chaos',
        rounds: 6,
        config: { timeLimits: { quest: 180, simultWindowMs: 1800 } },
        scoringWeights: { tasksCompleted: 1, completionTime: 1 },
      },
      {
        questId: 'bad-ideas-inc',
        rounds: 1,
        config: { timeLimits: { prep: 120, pitch: 60, voting: 45 } },
        scoringWeights: { votes: 1 },
      },
      {
        questId: 'lost-in-transmission',
        rounds: 1,
        config: { timeLimits: { step: 45 } },
        scoringWeights: { retainedElements: 1 },
      },
      {
        questId: 'the-plot-twist',
        rounds: 3,
        config: { timeLimits: { allocation: 120, event: 45 }, scenarioId: 'scn-college-fest' },
        scoringWeights: { budget: 20, satisfaction: 30, participation: 25, readiness: 25 },
      },
    ],
  },
  {
    id: 'tpl-leadership',
    name: 'Leadership Edition',
    description: 'Focused on role allocation, pressure decision-making, and adaptive strategy.',
    isBuiltIn: true,
    scoringSettings: { ...DEFAULT_SCORING_SETTINGS },
    createdAt: NOW,
    updatedAt: NOW,
    lineup: [
      {
        questId: 'find-your-fit',
        rounds: 1,
        config: { timeLimits: { select: 60, challenge: 90 } },
        scoringWeights: { accuracy: 1, speedTieBreaker: 1 },
      },
      {
        questId: 'colour-chaos',
        rounds: 6,
        config: { timeLimits: { quest: 180, simultWindowMs: 1800 } },
        scoringWeights: { tasksCompleted: 1, completionTime: 1 },
      },
      {
        questId: 'the-plot-twist',
        rounds: 3,
        config: { timeLimits: { allocation: 150, event: 60 }, scenarioId: 'scn-college-fest' },
        scoringWeights: { budget: 25, satisfaction: 25, participation: 20, readiness: 30 },
      },
    ],
  },
  {
    id: 'tpl-communication',
    name: 'Communication Edition',
    description: 'Hilarious chain interpretation, live pitching under twists, and rapid coordination.',
    isBuiltIn: true,
    scoringSettings: { ...DEFAULT_SCORING_SETTINGS },
    createdAt: NOW,
    updatedAt: NOW,
    lineup: [
      {
        questId: 'colour-chaos',
        rounds: 6,
        config: { timeLimits: { quest: 180, simultWindowMs: 1800 } },
        scoringWeights: { tasksCompleted: 1, completionTime: 1 },
      },
      {
        questId: 'lost-in-transmission',
        rounds: 1,
        config: { timeLimits: { step: 45 } },
        scoringWeights: { retainedElements: 1 },
      },
      {
        questId: 'bad-ideas-inc',
        rounds: 1,
        config: { timeLimits: { prep: 120, pitch: 60, voting: 45 } },
        scoringWeights: { votes: 1 },
      },
    ],
  },
  {
    id: 'tpl-entrepreneurship',
    name: 'Entrepreneurship Edition',
    description: 'Pitch absurd startups, react to market plot twists, and launch under budget constraints.',
    isBuiltIn: true,
    scoringSettings: { ...DEFAULT_SCORING_SETTINGS },
    createdAt: NOW,
    updatedAt: NOW,
    lineup: [
      {
        questId: 'bad-ideas-inc',
        rounds: 1,
        config: { timeLimits: { prep: 120, pitch: 60, voting: 45 } },
        scoringWeights: { votes: 1 },
      },
      {
        questId: 'the-plot-twist',
        rounds: 3,
        config: { timeLimits: { allocation: 120, event: 45 }, scenarioId: 'scn-startup-launch' },
        scoringWeights: { budget: 25, satisfaction: 30, participation: 25, readiness: 20 },
      },
    ],
  },
  {
    id: 'tpl-corporate',
    name: 'Corporate Team Building',
    description: 'Fast-paced teamwork and clarity sprint ideal for offsites and orientation days.',
    isBuiltIn: true,
    scoringSettings: { ...DEFAULT_SCORING_SETTINGS },
    createdAt: NOW,
    updatedAt: NOW,
    lineup: [
      {
        questId: 'find-your-fit',
        rounds: 1,
        config: { timeLimits: { select: 60, challenge: 75 } },
        scoringWeights: { accuracy: 1, speedTieBreaker: 1 },
      },
      {
        questId: 'colour-chaos',
        rounds: 6,
        config: { timeLimits: { quest: 160, simultWindowMs: 2000 } },
        scoringWeights: { tasksCompleted: 1, completionTime: 1 },
      },
      {
        questId: 'lost-in-transmission',
        rounds: 1,
        config: { timeLimits: { step: 45 } },
        scoringWeights: { retainedElements: 1 },
      },
      {
        questId: 'the-plot-twist',
        rounds: 3,
        config: { timeLimits: { allocation: 120, event: 45 }, scenarioId: 'scn-college-trip' },
        scoringWeights: { budget: 25, satisfaction: 25, participation: 25, readiness: 25 },
      },
    ],
  },
  {
    id: 'tpl-custom',
    name: 'Custom Edition',
    description: 'Start fresh with a blank slate and hand-pick quests from the Quest Library.',
    isBuiltIn: true,
    scoringSettings: { ...DEFAULT_SCORING_SETTINGS },
    createdAt: NOW,
    updatedAt: NOW,
    lineup: [],
  },
];
