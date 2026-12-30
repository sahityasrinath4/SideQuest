import { BUILT_IN_TEMPLATES } from '../data/eventTemplates';
import { getQuestModule } from '../engine/registry';
import { DEFAULT_SCORING_SETTINGS, assignStandardisedXp } from '../engine/scoring';
import type {
  CustomWordFolder,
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
import { getSupabaseClient, isSupabaseConfigured, supabaseProjectHost } from './supabaseClient';

const STORAGE_ROOM_PREFIX = 'sidequest_room_';
const STORAGE_LAST_CODE = 'sidequest_last_room_code';
const STORAGE_TEMPLATES_KEY = 'sidequest_event_templates';
const STORAGE_WORD_FOLDERS_KEY = 'sidequest_word_folders';
const STORAGE_PLAYER_SESSION = 'sidequest_player_session';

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
// Custom Word Folders Persistence
// =========================================================================
export function loadWordFolders(): CustomWordFolder[] {
  try {
    const raw = localStorage.getItem(STORAGE_WORD_FOLDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (f): f is CustomWordFolder =>
        Boolean(f) &&
        typeof f === 'object' &&
        typeof (f as CustomWordFolder).id === 'string' &&
        typeof (f as CustomWordFolder).name === 'string' &&
        Array.isArray((f as CustomWordFolder).words)
    );
  } catch {
    return [];
  }
}

export function saveWordFolders(folders: CustomWordFolder[]): CustomWordFolder[] {
  try {
    localStorage.setItem(STORAGE_WORD_FOLDERS_KEY, JSON.stringify(folders));
  } catch {
    // ignore storage quota errors
  }
  return folders;
}

export function upsertWordFolder(folder: CustomWordFolder): CustomWordFolder[] {
  const existing = loadWordFolders();
  const stamped: CustomWordFolder = { ...folder, updatedAt: Date.now() };
  const next = existing.some((f) => f.id === folder.id)
    ? existing.map((f) => (f.id === folder.id ? stamped : f))
    : [...existing, stamped];
  return saveWordFolders(next);
}

export function deleteWordFolder(folderId: string): CustomWordFolder[] {
  const existing = loadWordFolders();
  const next = existing.filter((f) => f.id !== folderId);
  return saveWordFolders(next);
}

export function setRoomActiveWordFolders(
  room: RoomState,
  allFolders: CustomWordFolder[],
  activeFolderIds: string[]
): RoomState {
  const idSet = new Set(activeFolderIds);
  const cleanIds = allFolders.filter((f) => idSet.has(f.id)).map((f) => f.id);
  return persistAndBroadcastRoom({
    ...room,
    wordFolders: allFolders,
    activeWordFolderIds: cleanIds,
  });
}

// =========================================================================
// BroadcastChannel + localStorage Cache & Live Supabase Sync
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
    const parsed = JSON.parse(raw) as RoomState;
    if ((parsed.mode as string) !== 'live') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function persistAndBroadcastRoom(
  state: RoomState,
  options?: { skipRemoteSync?: boolean }
): RoomState {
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

  // Sync authoritative state to Supabase rooms table when running as host
  if (!options?.skipRemoteSync && isSupabaseConfigured) {
    const client = getSupabaseClient();
    if (client) {
      client
        .rpc('sq_sync_room_snapshot', { p_room_code: key, p_snapshot: stamped })
        .then(({ error }) => {
          if (error) {
            console.warn('Supabase sync snapshot warning:', error.message);
            if (typeof window !== 'undefined') {
              window.dispatchEvent(
                new CustomEvent('sq-sync-error', { detail: { code: key, message: error.message } })
              );
            }
          }
        });
    }
  }
  return stamped;
}

export interface FetchRoomResult {
  room: RoomState | null;
  error: string | null;
  configured: boolean;
  projectHost: string | null;
}

export async function fetchRoomDetailedFromSupabase(code: string): Promise<FetchRoomResult> {
  if (!isSupabaseConfigured) {
    return {
      room: null,
      error: 'Supabase is not configured in this build (missing VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY).',
      configured: false,
      projectHost: null,
    };
  }
  const client = getSupabaseClient();
  if (!client) {
    return {
      room: null,
      error: 'Unable to initialize Supabase client.',
      configured: false,
      projectHost: supabaseProjectHost,
    };
  }
  const key = code.trim().toUpperCase();
  if (!key) {
    return { room: null, error: 'Enter a room code.', configured: true, projectHost: supabaseProjectHost };
  }
  const { data, error } = await client
    .from('rooms')
    .select('code, public_snapshot')
    .eq('code', key)
    .maybeSingle();
  if (error) {
    console.warn('Supabase fetch room warning:', error.message);
    return {
      room: null,
      error: error.message,
      configured: true,
      projectHost: supabaseProjectHost,
    };
  }
  if (!data) {
    return {
      room: null,
      error: null,
      configured: true,
      projectHost: supabaseProjectHost,
    };
  }
  const snap = data.public_snapshot as RoomState | null | undefined;
  if (!snap) {
    return {
      room: null,
      error: `Room "${key}" exists in Supabase but has an empty public_snapshot.`,
      configured: true,
      projectHost: supabaseProjectHost,
    };
  }
  if ((snap.mode as string) !== 'live') {
    return {
      room: null,
      error: `Room "${key}" is not a live room.`,
      configured: true,
      projectHost: supabaseProjectHost,
    };
  }
  try {
    localStorage.setItem(`${STORAGE_ROOM_PREFIX}${key}`, JSON.stringify(snap));
  } catch {
    // ignore storage quota errors
  }
  const listeners = localListeners.get(key);
  if (listeners) listeners.forEach((fn) => fn(snap));
  return { room: snap, error: null, configured: true, projectHost: supabaseProjectHost };
}

export async function fetchRoomFromSupabase(code: string): Promise<RoomState | null> {
  const res = await fetchRoomDetailedFromSupabase(code);
  return res.room;
}

export interface HostRoomSummary {
  code: string;
  title: string;
  stage: string;
  updatedAt: string;
}

export async function listHostRoomsFromSupabase(hostUserId: string): Promise<HostRoomSummary[]> {
  if (!isSupabaseConfigured || !hostUserId) return [];
  const client = getSupabaseClient();
  if (!client) return [];
  const { data, error } = await client
    .from('rooms')
    .select('code, title, stage, updated_at')
    .eq('host_user_id', hostUserId)
    .order('updated_at', { ascending: false })
    .limit(10);
  if (error || !data) return [];
  return data.map((row) => ({
    code: String(row.code),
    title: String(row.title ?? 'SIDEQUEST Live Event'),
    stage: String(row.stage ?? 'lobby'),
    updatedAt: String(row.updated_at ?? ''),
  }));
}

// =========================================================================
// Host-Authoritative Player Action Broadcast (Supabase Realtime)
// Players broadcast join/quest diffs; only the verified host persists them.
// =========================================================================
const SQ_DEL = '__SQ_DEL__';

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function computeDataDiff(
  prev: Record<string, unknown>,
  next: Record<string, unknown>
): Record<string, unknown> {
  const diff: Record<string, unknown> = {};
  for (const key of Object.keys(next)) {
    const pv = prev[key];
    const nv = next[key];
    if (pv === nv) continue;
    if (isPlainObject(pv) && isPlainObject(nv)) {
      const nested = computeDataDiff(pv, nv);
      if (Object.keys(nested).length > 0) diff[key] = nested;
    } else if (JSON.stringify(pv) !== JSON.stringify(nv)) {
      diff[key] = nv;
    }
  }
  for (const key of Object.keys(prev)) {
    if (!(key in next)) diff[key] = SQ_DEL;
  }
  return diff;
}

export function applyDataDiff(
  base: Record<string, unknown>,
  diff: Record<string, unknown>
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...base };
  for (const key of Object.keys(diff)) {
    const dv = diff[key];
    if (dv === SQ_DEL) {
      delete out[key];
    } else if (isPlainObject(dv) && isPlainObject(out[key])) {
      out[key] = applyDataDiff(out[key] as Record<string, unknown>, dv);
    } else {
      out[key] = dv;
    }
  }
  return out;
}

export type PlayerActionMessage =
  | { type: 'PLAYER_JOIN'; player: Player }
  | { type: 'QUEST_DATA_DIFF'; instanceId: string; diff: Record<string, unknown>; phase?: string; phaseDurationSec?: number };

const actionChannels = new Map<string, { channel: ReturnType<NonNullable<ReturnType<typeof getSupabaseClient>>['channel']>; ready: Promise<void> }>();

function getOrCreateActionChannel(roomCode: string) {
  const client = getSupabaseClient();
  if (!client) return null;
  const key = roomCode.trim().toUpperCase();
  const existing = actionChannels.get(key);
  if (existing) return existing;
  const channel = client.channel(`sq_actions_${key}`, {
    config: { broadcast: { ack: false, self: false } },
  });
  const ready = new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('Realtime channel timeout')), 4000);
    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        window.clearTimeout(timer);
        resolve();
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        window.clearTimeout(timer);
        actionChannels.delete(key);
        reject(new Error(status));
      }
    });
  });
  const entry = { channel, ready };
  actionChannels.set(key, entry);
  return entry;
}

export async function sendPlayerAction(
  roomCode: string,
  action: PlayerActionMessage
): Promise<boolean> {
  if (!isSupabaseConfigured) return false;
  const entry = getOrCreateActionChannel(roomCode);
  if (!entry) return false;
  try {
    await entry.ready;
    const res = await entry.channel.send({
      type: 'broadcast',
      event: 'player_action',
      payload: action,
    });
    return res === 'ok';
  } catch (err) {
    console.warn('Realtime player action warning:', err);
    return false;
  }
}

export function subscribeToPlayerActions(
  code: string,
  onAction: (action: PlayerActionMessage) => void
): () => void {
  if (!isSupabaseConfigured) return () => {};
  const client = getSupabaseClient();
  if (!client) return () => {};
  const key = code.trim().toUpperCase();
  const channel = client
    .channel(`sq_actions_${key}`, {
      config: { broadcast: { ack: false, self: false } },
    })
    .on('broadcast', { event: 'player_action' }, ({ payload }) => {
      if (payload && typeof payload === 'object' && 'type' in payload) {
        onAction(payload as PlayerActionMessage);
      }
    })
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}

export async function createLiveRoom(params: {
  title: string;
  teamCount?: number;
  template?: EventTemplate;
  hostUserId: string;
}): Promise<RoomState> {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.');
  }
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Unable to initialize Supabase client.');
  }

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
  const now = Date.now();
  const room: RoomState = {
    id: generateId('room'),
    code,
    title: params.title.trim() || 'SIDEQUEST Live Event',
    mode: 'live',
    hostUserId: params.hostUserId,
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
    createdAt: now,
    updatedAt: now,
  };

  // Persist directly into public.rooms and fail loudly if Supabase rejects it
  const { error: insertErr } = await client.from('rooms').insert({
    code: room.code,
    title: room.title,
    host_user_id: room.hostUserId,
    stage: room.stage,
    locked: room.locked,
    reveal_upcoming_quests: room.revealUpcomingQuests,
    scoring_settings: room.scoringSettings,
    public_snapshot: room,
  });

  if (insertErr) {
    // Fallback to upsert RPC in case of schema/policy cache edge cases
    const { error: rpcErr } = await client.rpc('sq_sync_room_snapshot', {
      p_room_code: room.code,
      p_snapshot: room,
    });
    if (rpcErr) {
      throw new Error(`Failed to create room in Supabase: ${insertErr.message} (RPC: ${rpcErr.message})`);
    }
  }

  try {
    localStorage.setItem(`${STORAGE_ROOM_PREFIX}${room.code}`, JSON.stringify(room));
    localStorage.setItem(STORAGE_LAST_CODE, room.code);
  } catch {
    // ignore storage quota errors
  }
  const listeners = localListeners.get(room.code);
  if (listeners) listeners.forEach((fn) => fn(room));
  getChannel(room.code)?.postMessage({ type: 'ROOM_UPDATE', state: room });
  return room;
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
// Room Creation & Lineup Builders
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
  mode?: RoomMode;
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
    mode: 'live',
    hostUserId: params.hostUserId ?? '',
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

export function joinPlayer(
  room: RoomState,
  name: string,
  existingPlayerId?: string,
  options?: { skipRemoteSync?: boolean }
): { room: RoomState; player: Player } {
  const cleanName = name.trim().slice(0, 28);
  if (existingPlayerId) {
    const existing = room.players.find((p) => p.id === existingPlayerId);
    if (existing) {
      const updated: Player = { ...existing, name: cleanName || existing.name, connected: true, lastSeenAt: Date.now() };
      const nextRoom = persistAndBroadcastRoom(
        {
          ...room,
          players: room.players.map((p) => (p.id === existing.id ? updated : p)),
        },
        options
      );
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
  const nextRoom = persistAndBroadcastRoom(
    { ...room, players: [...room.players, player] },
    options
  );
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
