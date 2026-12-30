import type React from 'react';

export type QuestCategory =
  | 'Leadership'
  | 'Communication'
  | 'Strategy'
  | 'Creativity'
  | 'Teamwork'
  | 'Entertainment'
  | 'Problem-solving'
  | 'Entrepreneurship'
  | 'General Knowledge';

export const ALL_QUEST_CATEGORIES: QuestCategory[] = [
  'Leadership',
  'Communication',
  'Strategy',
  'Creativity',
  'Teamwork',
  'Entertainment',
  'Problem-solving',
  'Entrepreneurship',
  'General Knowledge',
];

export type RoomMode = 'live';

export type RoomStage =
  | 'lobby'
  | 'quest_intro'
  | 'quest_active'
  | 'quest_results'
  | 'leaderboard'
  | 'finale';

export interface Team {
  id: string;
  name: string;
  color: string;
  symbol: string;
  order: number;
}

export interface Player {
  id: string;
  name: string;
  teamId: string | null;
  connected: boolean;
  ready: boolean;
  joinedAt: number;
  lastSeenAt: number;
  isSimulated?: boolean;
}

export interface QuestLineupItem {
  instanceId: string;
  questId: string;
  order: number;
  status: 'scheduled' | 'active' | 'completed' | 'skipped';
  config: QuestConfig;
  scoringWeights: Record<string, number>;
  rounds: number;
}

export interface QuestConfig {
  timeLimits: Record<string, number>;
  enabledContentIds?: string[];
  [key: string]: unknown;
}

export interface ScoringSettings {
  maxRankXp: number;
  minRankXp: number;
  customRankXp?: number[]; // optional override indexed by rank (0-based)
}

export interface XpTransaction {
  id: string;
  teamId: string;
  questInstanceId: string | null;
  questId: string | null;
  amount: number;
  reason: string;
  type: 'quest_award' | 'manual_adjustment' | 'power_up' | 'reversal';
  createdAt: number;
  reversed?: boolean;
  reversesTxId?: string;
}

export interface QuestResultRow {
  teamId: string;
  rank: number;
  rawScore: number;
  rawLabel: string;
  tieBreakerMs?: number | null;
  awardedXp: number;
  explicitXp?: number;
  breakdown?: Record<string, string | number>;
}

export interface CustomWordFolder {
  id: string;
  name: string;
  description?: string;
  words: string[];
  createdAt: number;
  updatedAt: number;
}

export interface CompletedQuestRecord {
  questInstanceId: string;
  questId: string;
  completedAt: number;
  results: QuestResultRow[];
  skillUnlocked: string;
}

export interface ActiveTimer {
  endsAt: number | null;
  paused: boolean;
  pausedRemainingMs: number | null;
  durationMs: number;
}

export interface QuestRuntimeState {
  questInstanceId: string;
  questId: string;
  phase: string;
  startedAt: number;
  timer: ActiveTimer;
  data: Record<string, unknown>;
}

export interface EventTemplate {
  id: string;
  name: string;
  description: string;
  isBuiltIn: boolean;
  lineup: Array<{
    questId: string;
    rounds: number;
    config: QuestConfig;
    scoringWeights: Record<string, number>;
  }>;
  scoringSettings: ScoringSettings;
  createdAt: number;
  updatedAt: number;
}

export interface RoomState {
  id: string;
  code: string;
  title: string;
  mode: RoomMode;
  hostUserId: string;
  stage: RoomStage;
  locked: boolean;
  revealUpcomingQuests: boolean;
  teams: Team[];
  players: Player[];
  lineup: QuestLineupItem[];
  activeQuestInstanceId: string | null;
  activeQuestState: QuestRuntimeState | null;
  scoringSettings: ScoringSettings;
  transactions: XpTransaction[];
  completedQuests: CompletedQuestRecord[];
  finaleRevealStep: number; // 0=hidden, 1=3rd, 2=2nd, 3=1st/all+confetti
  customContent: Record<string, unknown>;
  wordFolders?: CustomWordFolder[];
  activeWordFolderIds?: string[];
  disabledQuestIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface QuestContextProps {
  room: RoomState;
  lineupItem: QuestLineupItem;
  questState: QuestRuntimeState;
  currentPlayer?: Player | null;
  updateQuestData: (updater: (prev: Record<string, unknown>) => Record<string, unknown>) => void;
  setQuestPhase: (phase: string, timerDurationSec?: number | null) => void;
  updateQuestState?: (options: {
    dataUpdater?: (prev: Record<string, unknown>) => Record<string, unknown>;
    phase?: string;
    timerDurationSec?: number | null;
  }) => void;
  pauseOrResumeTimer: () => void;
  completeQuest: (results: Omit<QuestResultRow, 'awardedXp'>[]) => void;
  simulateAction?: (actionType: string) => void;
  isHost?: boolean;
  isDisplay?: boolean;
}

export interface QuestModule {
  id: string;
  name: string;
  shortTagline: string;
  description: string;
  instructions: string[];
  categories: QuestCategory[];
  skillsUnlocked: string;
  estimatedDurationMin: number;
  minParticipants: number;
  maxParticipants: number;
  teamSizeRequirement: string;
  visualIdentity: {
    pastelBg: string;
    accentColor: string;
    borderColor: string;
    iconName: string;
    badgeLabel: string;
  };
  defaultEnabled: boolean;
  defaultRounds: number;
  defaultConfig: QuestConfig;
  defaultScoringWeights: Record<string, number>;
  phases: Array<{ id: string; label: string }>;
  createInitialState: (room: RoomState, item: QuestLineupItem) => Record<string, unknown>;
  validateConfig?: (config: QuestConfig) => string[];
  HostView: React.ComponentType<QuestContextProps>;
  PlayerView: React.ComponentType<QuestContextProps>;
  DisplayView: React.ComponentType<QuestContextProps>;
  ContentEditor?: React.ComponentType<{
    room: RoomState;
    onSaveCustomContent: (questId: string, content: unknown) => void;
  }>;
}
