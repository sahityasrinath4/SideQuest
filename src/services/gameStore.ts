import { BUILT_IN_TEMPLATES } from '../data/eventTemplates';
import { getQuestModule } from '../engine/registry';
import { DEFAULT_SCORING_SETTINGS, assignStandardisedXp } from '../engine/scoring';
import type {
  EventTemplate,
  Player,
  QuestConfig,
  QuestLineupItem,
  QuestResultRow,
  RoomMode,
  RoomState,
  RoomStage,
  ScoringSettings,
  Team,
  XpTransaction,
} from '../engine/types';
import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient';

const STORAGE_ROOM_PREFIX = 'sidequest_room_';
const STORAGE_LAST_CODE = 'sidequest_last_room_code';
const STORAGE_TEMPLATES_KEY = 'sidequest_event_templates';
const STORAGE_PLAYER_SESSION = 'sidequest_player_session';
const STORAGE_PRACTICE_ADMIN = 'sidequest_practice_admin_session';

const DEFAULT_TEAM_PRESETS: Array<{ name: string; color: string; symbol: string }> = [
  { name: 'Team 1', color: '#F8DCD6', symbol: '▲' },
  { name: 'Team 2', color: '#DCEAF9', symbol: '●' },
  { name: 'Team 3', color: '#FAF0B8', symbol: '★' },
  { name: 'Team 4', color: '#E6DBFA', symbol: '◆' },
  { name: 'Team 5', color: '#D9ED9D', symbol: '■' },
  { name: 'Team 6', color: '#EAAE71', symbol: '⬡' },
  { name: 'Team 7', color: '#F8DCD6', symbol: '✚' },
  { name: 'Team 8', color: '#DCEAF9', symbol: '◩' },
];

const SIM_NAMES = [
  'Aarav', 'Diya', 'Kabir', 'Meera', 'Rohan', 'Ananya', 'Vikram', 'Sneha',
  'Arjun', 'Priya', 'Karan', 'Nisha', 'Siddharth', 'Riya', 'Aditya', 'Tanvi',
  'Dev', 'Kavya', 'Nikhil', 'Pooja', 'Rahul', 'Ishita', 'Varun', 'Shreya',
  'Yash', 'Aisha', 'Manav', 'Tara', 'Samar', 'Maya', 'Pranav', 'Zara',
  'Harsh', 'Kriti', 'Gaurav', 'Naina', 'Dhruv', 'Simran', 'Kunal', 'Elena',
];

export function generateId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export interface PlayerSession {
  playerId: string;
  roomCode: string;
  name: string;
  mode: RoomMode;
}

export function loadPlayerSession(roomCode?: string): PlayerSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_PLAYER_SESSION);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PlayerSession;
    if (roomCode && parsed.roomCode.toUpperCase() !== roomCode.toUpperCase()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function savePlayerSession(session: PlayerSession | null): void {
  try {
    if (!session) localStorage.removeItem(STORAGE_PLAYER_SESSION);
    else localStorage.setItem(STORAGE_PLAYER_SESSION, JSON.stringify(session));
  } catch {
    // ignore storage quota errors
  }
}

export function isPracticeAdminSignedIn(): boolean {
  try {
    return localStorage.getItem(STORAGE_PRACTICE_ADMIN) === 'true';
  } catch {
    return false;
  }
}

export function setPracticeAdminSignedIn(signedIn: boolean): void {
  try {
    if (signedIn) localStorage.setItem(STORAGE_PRACTICE_ADMIN, 'true');
    else localStorage.removeItem(STORAGE_PRACTICE_ADMIN);
  } catch {
    // ignore
  }
}

// =========================================================================
// Event Templates Persistence
// =========================================================================
export function loadEventTemplates(): EventTemplate[] {
  try {
    const raw = localStorage.getItem(STORAGE_TEMPLATES_KEY);
    if (!raw) return [...BUILT_IN_TEMPLATES];
    const custom = JSON.parse(raw) as EventTemplate[];
    const builtInIds = new Set(BUILT_IN_TEMPLATES.map((t) => t.id));
    // Allow overrides of custom templates while preserving built-ins unless edited
    const mergedMap = new Map<string, EventTemplate>();
    for (const b of BUILT_IN_TEMPLATES) mergedMap.set(b.id, b);
    for (const c of custom) {
      mergedMap.set(c.id, { ...c, isBuiltIn: builtInIds.has(c.id) ? false : c.isBuiltIn });
    }
    return Array.from(mergedMap.values());
  } catch {
    return [...BUILT_IN_TEMPLATES];
  }
}

export function saveEventTemplate(template: EventTemplate): EventTemplate[] {
  const existing = loadEventTemplates();
  const next = existing.some((t) => t.id === template.id)
    ? existing.map((t) => (t.id === template.id ? { ...template, updatedAt: Date.now() } : t))
    : [...existing, { ...template, createdAt: Date.now(), updatedAt: Date.now() }];
  try {
    localStorage.setItem(
      STORAGE_TEMPLATES_KEY,
      JSON.stringify(next.filter((t) => !BUILT_IN_TEMPLATES.some((b) => b.id === t.id && JSON.stringify(b) === JSON.stringify(t))))
    );
  } catch {
    // ignore
  }
  return next;
}

export function deleteEventTemplate(templateId: string): EventTemplate[] {
  const existing = loadEventTemplates();
  const next = existing.filter((t) => t.id !== templateId || t.isBuiltIn);
  try {
    localStorage.setItem(
      STORAGE_TEMPLATES_KEY,
      JSON.stringify(next.filter((t) => !t.isBuiltIn))
    );
  } catch {
    // ignore
  }
  return next;
}

// =========================================================================
// BroadcastChannel + localStorage Real-Time Sync for Practice Mode
// =========================================================================
type RoomListener = (state: RoomState) => void;
const localListeners = new Map<string, Set<RoomListener>>();
const channels = new Map<string, BroadcastChannel>();

function getChannel(roomCode: string): BroadcastChannel | null {
  if (typeof window === 'undefined' || !('BroadcastChannel' in window)) return null;
  const key = roomCode.toUpperCase();
  if (!channels.has(key)) {
    const ch = new BroadcastChannel(`sidequest_room_${key}`);
    ch.onmessage = (ev) => {
      if (ev.data?.type === 'ROOM_UPDATE' && ev.data.state) {
        const nextState = ev.data.state as RoomState;
        const listeners = localListeners.get(key);
        if (listeners) listeners.forEach((fn) => fn(nextState));
      }
    };
    channels.set(key, ch);
  }
  return channels.get(key)!;
}

export function getLastRoomCode(): string | null {
  try {
    return localStorage.getItem(STORAGE_LAST_CODE);
  } catch {
    return null;
  }
}

export function loadRoom(code: string): RoomState | null {
  try {
    const raw = localStorage.getItem(`${STORAGE_ROOM_PREFIX}${code.toUpperCase()}`);
    if (!raw) return null;
    return JSON.parse(raw) as RoomState;
  } catch {
    return null;
  }
}

export function persistAndBroadcastRoom(state: RoomState): RoomState {
  const stamped: RoomState = { ...state, updatedAt: Date.now() };
  const key = stamped.code.toUpperCase();
  try {
    localStorage.setItem(`${STORAGE_ROOM_PREFIX}${key}`, JSON.stringify(stamped));
    localStorage.setItem(STORAGE_LAST_CODE, key);
  } catch (e) {
    console.warn('Could not persist room to localStorage (possibly quota exceeded):', e);
  }
  const listeners = localListeners.get(key);
  if (listeners) listeners.forEach((fn) => fn(stamped));
  getChannel(key)?.postMessage({ type: 'ROOM_UPDATE', state: stamped });

  // Best-effort sync to Supabase room_state table when running in live mode
  if (stamped.mode === 'live' && isSupabaseConfigured) {
    const client = getSupabaseClient();
    if (client) {
      client
        .rpc('sq_sync_room_snapshot', { p_room_code: key, p_snapshot: stamped })
        .then(({ error }) => {
          if (error) console.warn('Supabase sync snapshot warning:', error.message);
        });
    }
  }
  return stamped;
}

export function subscribeToRoom(code: string, listener: RoomListener): () => void {
  const key = code.toUpperCase();
  if (!localListeners.has(key)) localListeners.set(key, new Set());
  localListeners.get(key)!.add(listener);
  getChannel(key);

  const onStorage = (ev: StorageEvent) => {
    if (ev.key === `${STORAGE_ROOM_PREFIX}${key}` && ev.newValue) {
      try {
        listener(JSON.parse(ev.newValue) as RoomState);
      } catch {
        // ignore
      }
    }
  };
  window.addEventListener('storage', onStorage);

  // Supabase Realtime channel subscription for live cross-device rooms
  let supaUnsub: (() => void) | null = null;
  if (isSupabaseConfigured) {
    const client = getSupabaseClient();
    if (client) {
      const rtChannel = client
        .channel(`sq_live_${key}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'rooms', filter: `code=eq.${key}` },
          (payload) => {
            const snap = (payload.new as { public_snapshot?: RoomState })?.public_snapshot;
            if (snap) {
              try {
                localStorage.setItem(`${STORAGE_ROOM_PREFIX}${key}`, JSON.stringify(snap));
              } catch {
                // ignore
              }
              listener(snap);
            }
          }
        )
        .subscribe();
      supaUnsub = () => {
        client.removeChannel(rtChannel);
      };
    }
  }

  return () => {
    localListeners.get(key)?.delete(listener);
    window.removeEventListener('storage', onStorage);
    if (supaUnsub) supaUnsub();
  };
}

// =========================================================================
// Room Creation & Simulation Builders
// =========================================================================
export function createLineupFromTemplate(template: EventTemplate): QuestLineupItem[] {
  return template.lineup
    .filter((entry) => Boolean(getQuestModule(entry.questId)))
    .map((entry, idx) => ({
      instanceId: generateId('qi'),
      questId: entry.questId,
      order: idx,
      status: 'scheduled',
      rounds: entry.rounds,
      config: JSON.parse(JSON.stringify(entry.config)) as QuestConfig,
      scoringWeights: { ...entry.scoringWeights },
    }));
}

export function createRoom(params: {
  title: string;
  mode: RoomMode;
  teamCount?: number;
  template?: EventTemplate;
  hostUserId?: string;
}): RoomState {
  const code = generateRoomCode();
  const teamCount = Math.max(2, Math.min(10, params.teamCount ?? 5));
  const teams: Team[] = Array.from({ length: teamCount }, (_, i) => {
    const preset = DEFAULT_TEAM_PRESETS[i % DEFAULT_TEAM_PRESETS.length];
    return {
      id: generateId('team'),
      name: preset.name,
      color: preset.color,
      symbol: preset.symbol,
      order: i,
    };
  });

  const tpl = params.template ?? BUILT_IN_TEMPLATES[0];
  const room: RoomState = {
    id: generateId('room'),
    code,
    title: params.title.trim() || 'SIDEQUEST Live Event',
    mode: params.mode,
    hostUserId: params.hostUserId ?? 'practice-host',
    stage: 'lobby',
    locked: false,
    revealUpcomingQuests: false,
    teams,
    players: [],
    lineup: createLineupFromTemplate(tpl),
    activeQuestInstanceId: null,
    activeQuestState: null,
    scoringSettings: { ...(tpl.scoringSettings ?? DEFAULT_SCORING_SETTINGS) },
    transactions: [],
    completedQuests: [],
    finaleRevealStep: 0,
    customContent: {},
    disabledQuestIds: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  return persistAndBroadcastRoom(room);
}

export function simulatePilotParticipants(room: RoomState, count = 40): RoomState {
  const existingSim = room.players.filter((p) => p.isSimulated).length;
  const toCreate = Math.max(0, count - existingSim);
  const now = Date.now();
  const newPlayers: Player[] = Array.from({ length: toCreate }, (_, i) => {
    const name = SIM_NAMES[(existingSim + i) % SIM_NAMES.length] + (existingSim + i >= SIM_NAMES.length ? ` ${existingSim + i + 1}` : '');
    const team = room.teams.length > 0 ? room.teams[(existingSim + i) % room.teams.length] : null;
    return {
      id: generateId('sim'),
      name,
      teamId: team?.id ?? null,
      connected: true,
      ready: true,
      joinedAt: now + i,
      lastSeenAt: now,
      isSimulated: true,
    };
  });
  return persistAndBroadcastRoom({
    ...room,
    players: [...room.players, ...newPlayers],
  });
}

export function createDemoRoomWith40Players(): RoomState {
  const room = createRoom({
    title: 'College Fest Pilot (Practice)',
    mode: 'practice',
    teamCount: 5,
    template: BUILT_IN_TEMPLATES[0],
  });
  return simulatePilotParticipants(room, 40);
}

// =========================================================================
// Core Room Mutators
// =========================================================================
export function addTeam(room: RoomState, name: string, color?: string): RoomState {
  const preset = DEFAULT_TEAM_PRESETS[room.teams.length % DEFAULT_TEAM_PRESETS.length];
  const team: Team = {
    id: generateId('team'),
    name: name.trim() || preset.name,
    color: color || preset.color,
    symbol: preset.symbol,
    order: room.teams.length,
  };
  return persistAndBroadcastRoom({ ...room, teams: [...room.teams, team] });
}

export function updateTeam(room: RoomState, teamId: string, patch: Partial<Pick<Team, 'name' | 'color' | 'symbol'>>): RoomState {
  return persistAndBroadcastRoom({
    ...room,
    teams: room.teams.map((t) => (t.id === teamId ? { ...t, ...patch } : t)),
  });
}

export function removeTeam(room: RoomState, teamId: string): RoomState {
  return persistAndBroadcastRoom({
    ...room,
    teams: room.teams.filter((t) => t.id !== teamId).map((t, i) => ({ ...t, order: i })),
    players: room.players.map((p) => (p.teamId === teamId ? { ...p, teamId: null } : p)),
  });
}

export function joinPlayer(room: RoomState, name: string, existingPlayerId?: string): { room: RoomState; player: Player } {
  const cleanName = name.trim().slice(0, 28);
  if (existingPlayerId) {
    const existing = room.players.find((p) => p.id === existingPlayerId);
    if (existing) {
      const updated: Player = { ...existing, name: cleanName || existing.name, connected: true, lastSeenAt: Date.now() };
      const nextRoom = persistAndBroadcastRoom({
        ...room,
        players: room.players.map((p) => (p.id === existing.id ? updated : p)),
      });
      return { room: nextRoom, player: updated };
    }
  }
  if (room.locked) {
    throw new Error('This room is currently locked by the host.');
  }
  // Auto-balance into team with fewest players
  let chosenTeamId: string | null = null;
  if (room.teams.length > 0) {
    const counts = room.teams.map((t) => ({
      id: t.id,
      count: room.players.filter((p) => p.teamId === t.id).length,
    }));
    counts.sort((a, b) => a.count - b.count);
    chosenTeamId = counts[0].id;
  }
  const player: Player = {
    id: generateId('plr'),
    name: cleanName || 'Player',
    teamId: chosenTeamId,
    connected: true,
    ready: true,
    joinedAt: Date.now(),
    lastSeenAt: Date.now(),
  };
  const nextRoom = persistAndBroadcastRoom({ ...room, players: [...room.players, player] });
  return { room: nextRoom, player };
}

export function randomlyAssignTeams(room: RoomState): RoomState {
  if (room.teams.length === 0) return room;
  const shuffled = [...room.players];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const assignments = new Map<string, string>();
  shuffled.forEach((p, idx) => {
    assignments.set(p.id, room.teams[idx % room.teams.length].id);
  });
  return persistAndBroadcastRoom({
    ...room,
    players: room.players.map((p) => ({ ...p, teamId: assignments.get(p.id) ?? p.teamId })),
  });
}

export function movePlayerToTeam(room: RoomState, playerId: string, teamId: string | null): RoomState {
  return persistAndBroadcastRoom({
    ...room,
    players: room.players.map((p) => (p.id === playerId ? { ...p, teamId } : p)),
  });
}

export function setRoomStage(room: RoomState, stage: RoomStage): RoomState {
  return persistAndBroadcastRoom({ ...room, stage });
}

export function addQuestToLineup(room: RoomState, questId: string): RoomState {
  const mod = getQuestModule(questId);
  if (!mod) return room;
  const item: QuestLineupItem = {
    instanceId: generateId('qi'),
    questId,
    order: room.lineup.length,
    status: 'scheduled',
    rounds: mod.defaultRounds,
    config: JSON.parse(JSON.stringify(mod.defaultConfig)) as QuestConfig,
    scoringWeights: { ...mod.defaultScoringWeights },
  };
  return persistAndBroadcastRoom({ ...room, lineup: [...room.lineup, item] });
}

export function removeQuestFromLineup(room: RoomState, instanceId: string): RoomState {
  const target = room.lineup.find((i) => i.instanceId === instanceId);
  if (!target || target.status === 'completed') return room;
  return persistAndBroadcastRoom({
    ...room,
    lineup: room.lineup
      .filter((i) => i.instanceId !== instanceId)
      .map((i, idx) => ({ ...i, order: idx })),
  });
}

export function reorderLineup(room: RoomState, fromIndex: number, toIndex: number): RoomState {
  const items = [...room.lineup];
  if (fromIndex < 0 || toIndex < 0 || fromIndex >= items.length || toIndex >= items.length) return room;
  // Never allow reordering completed quests out of place
  if (items[fromIndex].status === 'completed' || items[toIndex].status === 'completed') return room;
  const [moved] = items.splice(fromIndex, 1);
  items.splice(toIndex, 0, moved);
  return persistAndBroadcastRoom({
    ...room,
    lineup: items.map((item, idx) => ({ ...item, order: idx })),
  });
}

export function skipQuestInLineup(room: RoomState, instanceId: string): RoomState {
  return persistAndBroadcastRoom({
    ...room,
    lineup: room.lineup.map((item) =>
      item.instanceId === instanceId && item.status !== 'completed'
        ? { ...item, status: item.status === 'skipped' ? 'scheduled' : 'skipped' }
        : item
    ),
  });
}

export function updateLineupItem(
  room: RoomState,
  instanceId: string,
  patch: Partial<Pick<QuestLineupItem, 'rounds' | 'config' | 'scoringWeights'>>
): RoomState {
  return persistAndBroadcastRoom({
    ...room,
    lineup: room.lineup.map((item) => (item.instanceId === instanceId ? { ...item, ...patch } : item)),
  });
}

export function prepareQuestIntro(room: RoomState, instanceId: string): RoomState {
  const item = room.lineup.find((i) => i.instanceId === instanceId);
  if (!item) return room;
  const mod = getQuestModule(item.questId);
  if (!mod) return room;
  return persistAndBroadcastRoom({
    ...room,
    stage: 'quest_intro',
    activeQuestInstanceId: item.instanceId,
    activeQuestState: {
      questInstanceId: item.instanceId,
      questId: item.questId,
      phase: mod.phases[0]?.id ?? 'setup',
      startedAt: Date.now(),
      timer: { endsAt: null, paused: false, pausedRemainingMs: null, durationMs: 0 },
      data: mod.createInitialState(room, item),
    },
  });
}

export const MIN_TEAM_SIZE = 3;

export function validateTeamsForQuest(
  room: RoomState,
  minPerTeam = MIN_TEAM_SIZE
): { ok: boolean; underfilledTeams: Array<{ team: Team; count: number }> } {
  if (room.teams.length === 0) {
    return { ok: false, underfilledTeams: [] };
  }
  const underfilledTeams = room.teams
    .map((team) => ({
      team,
      count: room.players.filter((p) => p.teamId === team.id).length,
    }))
    .filter((entry) => entry.count < minPerTeam);
  return { ok: underfilledTeams.length === 0, underfilledTeams };
}

export function launchActiveQuest(room: RoomState, initialTimerSec?: number | null): RoomState {
  if (!room.activeQuestState || !room.activeQuestInstanceId) return room;
  const now = Date.now();
  const durationMs = initialTimerSec && initialTimerSec > 0 ? initialTimerSec * 1000 : 0;
  const nextData =
    room.activeQuestState.questId === 'the-last-bell'
      ? { ...room.activeQuestState.data, startedAt: now, totalPausedMs: 0 }
      : room.activeQuestState.data;
  return persistAndBroadcastRoom({
    ...room,
    stage: 'quest_active',
    lineup: room.lineup.map((item) =>
      item.instanceId === room.activeQuestInstanceId ? { ...item, status: 'active' } : item
    ),
    activeQuestState: {
      ...room.activeQuestState,
      startedAt: now,
      timer: {
        endsAt: durationMs > 0 ? now + durationMs : null,
        paused: false,
        pausedRemainingMs: null,
        durationMs,
      },
      data: nextData,
    },
  });
}

export function setActiveQuestPhase(room: RoomState, phase: string, timerDurationSec?: number | null): RoomState {
  if (!room.activeQuestState) return room;
  const now = Date.now();
  let timer = room.activeQuestState.timer;
  if (timerDurationSec !== undefined) {
    if (timerDurationSec === null || timerDurationSec <= 0) {
      timer = { endsAt: null, paused: false, pausedRemainingMs: null, durationMs: 0 };
    } else {
      timer = {
        endsAt: now + timerDurationSec * 1000,
        paused: false,
        pausedRemainingMs: null,
        durationMs: timerDurationSec * 1000,
      };
    }
  }
  return persistAndBroadcastRoom({
    ...room,
    activeQuestState: {
      ...room.activeQuestState,
      phase,
      timer,
    },
  });
}

export function updateActiveQuestState(
  room: RoomState,
  options: {
    dataUpdater?: (prev: Record<string, unknown>) => Record<string, unknown>;
    phase?: string;
    timerDurationSec?: number | null;
  }
): RoomState {
  if (!room.activeQuestState) return room;
  const now = Date.now();
  const nextData = options.dataUpdater
    ? options.dataUpdater(room.activeQuestState.data)
    : room.activeQuestState.data;
  const nextPhase = options.phase ?? room.activeQuestState.phase;
  let timer = room.activeQuestState.timer;
  if (options.timerDurationSec !== undefined) {
    if (options.timerDurationSec === null || options.timerDurationSec <= 0) {
      timer = { endsAt: null, paused: false, pausedRemainingMs: null, durationMs: 0 };
    } else {
      timer = {
        endsAt: now + options.timerDurationSec * 1000,
        paused: false,
        pausedRemainingMs: null,
        durationMs: options.timerDurationSec * 1000,
      };
    }
  }
  return persistAndBroadcastRoom({
    ...room,
    activeQuestState: {
      ...room.activeQuestState,
      phase: nextPhase,
      timer,
      data: nextData,
    },
  });
}

export function toggleQuestPause(room: RoomState): RoomState {
  if (!room.activeQuestState) return room;
  const now = Date.now();
  const timer = room.activeQuestState.timer;
  const isLastBell = room.activeQuestState.questId === 'the-last-bell';

  if (timer.paused) {
    const rem = timer.pausedRemainingMs ?? 0;
    let nextData = room.activeQuestState.data;
    if (isLastBell) {
      const pausedAt = Number((nextData as { _pausedAt?: number })._pausedAt ?? now);
      const deltaMs = Math.max(0, now - pausedAt);
      const prevTotalPaused = Number((nextData as { totalPausedMs?: number }).totalPausedMs ?? 0);
      const rawProg = ((nextData as { teamProgress?: Record<string, Record<string, unknown>> }).teamProgress) ?? {};
      const nextProg: Record<string, Record<string, unknown>> = {};
      for (const [tid, tp] of Object.entries(rawProg)) {
        const frozenCd = typeof tp.cooldownPausedRemainingMs === 'number' ? tp.cooldownPausedRemainingMs : null;
        nextProg[tid] = {
          ...tp,
          cooldownUntil: frozenCd !== null && frozenCd > 0 ? now + frozenCd : null,
          cooldownPausedRemainingMs: null,
        };
      }
      nextData = {
        ...nextData,
        _pausedAt: undefined,
        totalPausedMs: prevTotalPaused + deltaMs,
        teamProgress: nextProg,
      };
    }
    return persistAndBroadcastRoom({
      ...room,
      activeQuestState: {
        ...room.activeQuestState,
        timer: {
          ...timer,
          paused: false,
          pausedRemainingMs: null,
          endsAt: rem > 0 ? now + rem : null,
        },
        data: nextData,
      },
    });
  } else {
    const rem = timer.endsAt ? Math.max(0, timer.endsAt - now) : 0;
    let nextData = room.activeQuestState.data;
    if (isLastBell) {
      const rawProg = ((nextData as { teamProgress?: Record<string, Record<string, unknown>> }).teamProgress) ?? {};
      const nextProg: Record<string, Record<string, unknown>> = {};
      for (const [tid, tp] of Object.entries(rawProg)) {
        const cdUntil = typeof tp.cooldownUntil === 'number' ? tp.cooldownUntil : null;
        const cdRem = cdUntil && cdUntil > now ? cdUntil - now : null;
        nextProg[tid] = {
          ...tp,
          cooldownPausedRemainingMs: cdRem,
          cooldownUntil: null,
        };
      }
      nextData = {
        ...nextData,
        _pausedAt: now,
        teamProgress: nextProg,
      };
    }
    return persistAndBroadcastRoom({
      ...room,
      activeQuestState: {
        ...room.activeQuestState,
        timer: {
          ...timer,
          paused: true,
          pausedRemainingMs: rem,
          endsAt: null,
        },
        data: nextData,
      },
    });
  }
}

export function completeActiveQuest(
  room: RoomState,
  rawResults: Omit<QuestResultRow, 'awardedXp'>[]
): RoomState {
  if (!room.activeQuestInstanceId || !room.activeQuestState) return room;
  const questId = room.activeQuestState.questId;
  const mod = getQuestModule(questId);
  const instanceId = room.activeQuestInstanceId;

  // Prevent duplicate XP awards for the same quest instance!
  const alreadyAwarded = room.transactions.some(
    (tx) => tx.questInstanceId === instanceId && tx.type === 'quest_award' && !tx.reversed
  );

  const awardedResults = assignStandardisedXp(rawResults, room.teams.length, room.scoringSettings);
  const newTransactions: XpTransaction[] = alreadyAwarded
    ? []
    : awardedResults.map((r) => ({
        id: generateId('tx'),
        teamId: r.teamId,
        questInstanceId: instanceId,
        questId,
        amount: r.awardedXp,
        reason: `${mod?.name ?? questId} — Rank #${r.rank} (${r.rawLabel})`,
        type: 'quest_award',
        createdAt: Date.now(),
      }));

  const completedRecord = {
    questInstanceId: instanceId,
    questId,
    completedAt: Date.now(),
    results: awardedResults,
    skillUnlocked: mod?.skillsUnlocked ?? '',
  };

  return persistAndBroadcastRoom({
    ...room,
    stage: 'quest_results',
    lineup: room.lineup.map((item) =>
      item.instanceId === instanceId ? { ...item, status: 'completed' } : item
    ),
    transactions: [...room.transactions, ...newTransactions],
    completedQuests: [
      ...room.completedQuests.filter((c) => c.questInstanceId !== instanceId),
      completedRecord,
    ],
  });
}

export function addManualXpAdjustment(
  room: RoomState,
  teamId: string,
  amount: number,
  reason: string
): RoomState {
  const tx: XpTransaction = {
    id: generateId('tx'),
    teamId,
    questInstanceId: null,
    questId: null,
    amount,
    reason: reason.trim() || (amount >= 0 ? 'Host bonus XP' : 'Host XP adjustment'),
    type: 'manual_adjustment',
    createdAt: Date.now(),
  };
  return persistAndBroadcastRoom({ ...room, transactions: [...room.transactions, tx] });
}

export function reverseXpTransaction(room: RoomState, txId: string): RoomState {
  const target = room.transactions.find((t) => t.id === txId);
  if (!target || target.reversed) return room;
  const reversalTx: XpTransaction = {
    id: generateId('tx'),
    teamId: target.teamId,
    questInstanceId: target.questInstanceId,
    questId: target.questId,
    amount: -target.amount,
    reason: `Reversed: ${target.reason}`,
    type: 'reversal',
    createdAt: Date.now(),
    reversesTxId: target.id,
  };
  return persistAndBroadcastRoom({
    ...room,
    transactions: [
      ...room.transactions.map((t) => (t.id === txId ? { ...t, reversed: true } : t)),
      reversalTx,
    ],
  });
}

export function getNextScheduledQuest(room: RoomState): QuestLineupItem | null {
  return [...room.lineup]
    .sort((a, b) => a.order - b.order)
    .find((item) => item.status === 'scheduled') ?? null;
}

export function updateScoringSettings(room: RoomState, settings: ScoringSettings): RoomState {
  return persistAndBroadcastRoom({ ...room, scoringSettings: settings });
}
