import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Award,
  Check,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FolderOpen,
  FolderPlus,
  GripVertical,
  Lock,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Shuffle,
  SkipForward,
  Trash2,
  Trophy,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import { SidequestLogo } from '../components/SidequestLogo';
import { CountdownTimer, QrCodeDisplay, SoundToggle } from '../components/SharedUI';
import { getAllQuests, getQuestModule, getQuestsByCategory } from '../engine/registry';
import { computeLeaderboard, exportResultsToCsv, getRankXpTable } from '../engine/scoring';
import { sound } from '../engine/sound';
import {
  ALL_QUEST_CATEGORIES,
  type CustomWordFolder,
  type EventTemplate,
  type QuestCategory,
  type RoomState,
} from '../engine/types';
import {
  validateEscapeRoomPack,
  type LastBellDifficulty,
  type LastBellDoorId,
  type LastBellPuzzlePack,
} from '../data/lastBellContent';
import { getAllLastBellPacks } from '../quests/the-last-bell';
import { DEFAULT_FIT_CHALLENGES, FIT_CATEGORIES, type FitChallenge } from '../data/fitContent';
import { DEFAULT_CHAOS_TASKS } from '../data/chaosContent';
import { DEFAULT_BAD_IDEAS, DEFAULT_PITCH_TWISTS } from '../data/badIdeasContent';
import { getActiveEventWords, getActiveWordFolders, parseWordList } from '../data/wordFolders';
import {
  type PicturePerfectDifficulty,
  type PicturePerfectSet,
} from '../data/picturePerfectContent';
import { getAllPicturePerfectSets } from '../quests/picture-perfect';
import {
  MIN_TEAM_SIZE,
  addManualXpAdjustment,
  addQuestToLineup,
  addTeam,
  applyDataDiff,
  completeActiveQuest,
  deleteEventTemplate,
  deleteWordFolder,
  fetchRoomFromSupabase,
  generateId,
  getNextScheduledQuest,
  launchActiveQuest,
  loadEventTemplates,
  loadRoom,
  loadWordFolders,
  movePlayerToTeam,
  persistAndBroadcastRoom,
  prepareQuestIntro,
  randomlyAssignTeams,
  removeQuestFromLineup,
  removeTeam,
  reorderLineup,
  reverseXpTransaction,
  saveEventTemplate,
  setActiveQuestPhase,
  setRoomActiveWordFolders,
  setRoomStage,
  skipQuestInLineup,
  subscribeToPlayerActions,
  subscribeToRoom,
  toggleQuestPause,
  updateActiveQuestState,
  updateLineupItem,
  updateScoringSettings,
  updateTeam,
  upsertWordFolder,
  validateTeamsForQuest,
} from '../services/gameStore';
import { getSupabaseClient, isSupabaseConfigured, verifyHostAdmin } from '../services/supabaseClient';

interface HostConsolePageProps {
  roomCode: string;
  navigate: (hash: string) => void;
}

type HostTab = 'control' | 'lobby' | 'lineup' | 'words' | 'library' | 'ledger';

const TEAM_COLORS = ['#F8DCD6', '#DCEAF9', '#FAF0B8', '#E6DBFA', '#D9ED9D', '#EAAE71'];

export const HostConsolePage: React.FC<HostConsolePageProps> = ({ roomCode, navigate }) => {
  const [room, setRoom] = useState<RoomState | null>(() => loadRoom(roomCode));
  const [tab, setTab] = useState<HostTab>('control');
  const [templates, setTemplates] = useState<EventTemplate[]>(() => loadEventTemplates());
  const [wordFolders, setWordFolders] = useState<CustomWordFolder[]>(() => loadWordFolders());
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderDesc, setNewFolderDesc] = useState('');
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [bulkWordsInput, setBulkWordsInput] = useState('');
  const [renameFolderInput, setRenameFolderInput] = useState('');
  const [newTeamName, setNewTeamName] = useState('');
  const [catFilter, setCatFilter] = useState<QuestCategory | 'All'>('All');
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [templateName, setTemplateName] = useState('');
  const [templateDesc, setTemplateDesc] = useState('');
  const [adjTeamId, setAdjTeamId] = useState('');
  const [adjAmount, setAdjAmount] = useState('10');
  const [adjReason, setAdjReason] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [customFitCat, setCustomFitCat] = useState('Campus Life');
  const [customFitPrompt, setCustomFitPrompt] = useState('');
  const [customFitAnswer, setCustomFitAnswer] = useState('');
  const [ppTitle, setPpTitle] = useState('');
  const [ppTheme, setPpTheme] = useState('Custom Event');
  const [ppDiff, setPpDiff] = useState<PicturePerfectDifficulty>('medium');
  const [ppUrls, setPpUrls] = useState<[string, string, string, string]>(['', '', '', '']);
  const [ppLabels, setPpLabels] = useState<[string, string, string, string]>(['', '', '', '']);
  const [lbTitle, setLbTitle] = useState('');
  const [lbDiff, setLbDiff] = useState<LastBellDifficulty>('medium');
  const [lbStory, setLbStory] = useState('');
  const [lbL1Code, setLbL1Code] = useState('1234');
  const [lbL1Clues, setLbL1Clues] = useState('The first digit is 1.\nThe second digit is 2.\nThe third digit is 3.\nThe fourth digit is 4.');
  const [lbL1Hint, setLbL1Hint] = useState('');
  const [lbL2Prompts, setLbL2Prompts] = useState<[string, string, string, string]>(['', '', '', '']);
  const [lbL2Answers, setLbL2Answers] = useState<[string, string, string, string]>(['', '', '', '']);
  const [lbL2Digits, setLbL2Digits] = useState<[string, string, string, string]>(['1', '2', '3', '4']);
  const [lbL2Hint, setLbL2Hint] = useState('');
  const [lbL3Evidence, setLbL3Evidence] = useState('verified|18:00|Security Log|Door A is sealed.\nverified|18:05|Maintenance|Door B is offline.\nverified|18:10|Campus Desk|Door C is open.');
  const [lbL3Door, setLbL3Door] = useState<LastBellDoorId>('C');
  const [lbL3Explain, setLbL3Explain] = useState('');
  const [lbL3Hint, setLbL3Hint] = useState('');
  const [lbErrors, setLbErrors] = useState<string[]>([]);
  const [previewQuestId, setPreviewQuestId] = useState<string | null>(null);
  const [bankQuestId, setBankQuestId] = useState<string>('find-your-fit');
  const [bankFitCat, setBankFitCat] = useState<string>('All');
  const [hostAuthStatus, setHostAuthStatus] = useState<'checking' | 'allowed' | 'denied'>(() =>
    isSupabaseConfigured ? 'checking' : 'denied'
  );

  useEffect(() => {
    let active = true;
    const client = getSupabaseClient();
    if (!client) {
      setHostAuthStatus('denied');
      return;
    }
    (async () => {
      try {
        const { data } = await client.auth.getSession();
        const user = data.session?.user;
        if (!user) {
          if (active) setHostAuthStatus('denied');
          return;
        }
        const check = await verifyHostAdmin(client, user);
        if (active) setHostAuthStatus(check.allowed ? 'allowed' : 'denied');
      } catch {
        if (active) setHostAuthStatus('denied');
      }
    })();
    return () => {
      active = false;
    };
  }, [roomCode]);

  useEffect(() => {
    if (hostAuthStatus === 'checking') return;
    let active = true;
    const local = loadRoom(roomCode);
    setRoom(local);
    fetchRoomFromSupabase(roomCode).then((remote) => {
      if (!active) return;
      if (remote) {
        setRoom(remote);
      } else if (local && hostAuthStatus === 'allowed') {
        // Ensure any local room opened by the verified host is immediately persisted in Supabase
        persistAndBroadcastRoom(local);
      }
    });
    const unsubRoom = subscribeToRoom(roomCode, (next) => setRoom(next));
    const unsubActions = subscribeToPlayerActions(roomCode, (action) => {
      setRoom((prev) => {
        if (!prev) return prev;
        if (action.type === 'PLAYER_JOIN') {
          const incoming = action.player;
          if (!incoming?.id || !incoming?.name) return prev;
          const existing = prev.players.find((p) => p.id === incoming.id);
          if (existing) {
            return persistAndBroadcastRoom({
              ...prev,
              players: prev.players.map((p) =>
                p.id === incoming.id
                  ? { ...p, name: incoming.name.slice(0, 28), connected: true, lastSeenAt: Date.now() }
                  : p
              ),
            });
          }
          if (prev.locked) return prev;
          // Assign new player to the smallest team
          const counts = new Map<string, number>();
          prev.teams.forEach((t) => counts.set(t.id, 0));
          prev.players.forEach((p) => {
            if (p.teamId && counts.has(p.teamId)) counts.set(p.teamId, (counts.get(p.teamId) ?? 0) + 1);
          });
          const targetTeam = prev.teams.reduce<typeof prev.teams[number] | null>((best, t) => {
            if (!best) return t;
            return (counts.get(t.id) ?? 0) < (counts.get(best.id) ?? 0) ? t : best;
          }, null);
          const cleanPlayer = {
            id: incoming.id,
            name: incoming.name.slice(0, 28),
            teamId: targetTeam?.id ?? null,
            connected: true,
            ready: true,
            joinedAt: Date.now(),
            lastSeenAt: Date.now(),
          };
          return persistAndBroadcastRoom({
            ...prev,
            players: [...prev.players, cleanPlayer],
          });
        }
        if (action.type === 'QUEST_DATA_DIFF') {
          if (
            prev.stage !== 'quest_active' ||
            !prev.activeQuestState ||
            prev.activeQuestInstanceId !== action.instanceId
          ) {
            return prev;
          }
          const mergedData = applyDataDiff(prev.activeQuestState.data, action.diff);
          const nextPhase = action.phase ?? prev.activeQuestState.phase;
          const nextTimer =
            typeof action.phaseDurationSec === 'number' && action.phaseDurationSec > 0
              ? {
                  ...prev.activeQuestState.timer,
                  durationSec: action.phaseDurationSec,
                  endsAt: Date.now() + action.phaseDurationSec * 1000,
                  paused: false,
                  pausedRemainingMs: null,
                }
              : prev.activeQuestState.timer;
          return persistAndBroadcastRoom({
            ...prev,
            activeQuestState: {
              ...prev.activeQuestState,
              phase: nextPhase,
              timer: nextTimer,
              data: mergedData,
            },
          });
        }
        return prev;
      });
    });
    const onSyncErr = (ev: Event) => {
      const detail = (ev as CustomEvent<{ code?: string; message?: string }>).detail;
      if (detail?.code === roomCode.toUpperCase() && detail.message) {
        setNotice(`Supabase sync error: ${detail.message}`);
        window.setTimeout(() => setNotice(null), 5000);
      }
    };
    window.addEventListener('sq-sync-error', onSyncErr);
    return () => {
      active = false;
      unsubRoom();
      unsubActions();
      window.removeEventListener('sq-sync-error', onSyncErr);
    };
  }, [roomCode, hostAuthStatus]);

  const showToast = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 2600);
  };

  const allQuests = useMemo(() => getAllQuests(), []);
  const filteredQuests = useMemo(() => getQuestsByCategory(catFilter), [catFilter]);

  if (hostAuthStatus === 'checking') {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center p-6 text-center space-y-3">
        <SidequestLogo size="md" />
        <p className="text-sm font-bold text-[#282339]/75">Verifying host access…</p>
      </div>
    );
  }

  if (hostAuthStatus === 'denied') {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center p-6 text-center space-y-4">
        <SidequestLogo size="md" />
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border-2 border-[#282339] bg-[#F8DCD6] text-xs font-bold uppercase tracking-wider">
          <Lock className="w-3.5 h-3.5" /> Authorised Host Only
        </div>
        <h1 className="text-3xl font-display font-extrabold">Host sign-in required</h1>
        <p className="text-sm text-[#282339]/75 max-w-sm">
          Only the authorised host can access the Host Console.
        </p>
        <button type="button" onClick={() => navigate('#/login')} className="sq-btn bg-[#7655B5] text-white px-5 py-2.5">
          Go to Host Login
        </button>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center p-6 text-center space-y-4">
        <SidequestLogo size="md" />
        <h1 className="text-3xl font-display font-extrabold">Room not found</h1>
        <p className="text-sm text-[#282339]/75 max-w-sm">
          Room code <span className="font-mono font-bold">{roomCode}</span> does not exist in this browser yet.
        </p>
        <button type="button" onClick={() => navigate('#/login')} className="sq-btn bg-[#7655B5] text-white px-5 py-2.5">
          Go to Host Login
        </button>
      </div>
    );
  }

  const leaderboard = computeLeaderboard(room.teams, room.transactions);
  const nextScheduled = getNextScheduledQuest(room);
  const activeItem = room.lineup.find((i) => i.instanceId === room.activeQuestInstanceId) ?? null;
  const activeMod = activeItem ? getQuestModule(activeItem.questId) : null;

  const estimatedTotalMin = room.lineup
    .filter((i) => i.status !== 'skipped')
    .reduce((sum, i) => sum + (getQuestModule(i.questId)?.estimatedDurationMin ?? 8), 0);

  const joinUrl = `${window.location.origin}${window.location.pathname}#/play/${room.code}`;

  const handleExportCsv = () => {
    const csv = exportResultsToCsv(room.teams, room.transactions, room.code);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sidequest-${room.code}-results.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported results CSV.');
  };

  const handleSaveTemplate = () => {
    const name = templateName.trim();
    if (!name) return;
    const tpl: EventTemplate = {
      id: `tpl_${Date.now().toString(36)}`,
      name,
      description: templateDesc.trim() || 'Custom event lineup saved from Host Console.',
      isBuiltIn: false,
      scoringSettings: { ...room.scoringSettings },
      createdAt: Date.now(),
      updatedAt: Date.now(),
      lineup: room.lineup.map((i) => ({
        questId: i.questId,
        rounds: i.rounds,
        config: JSON.parse(JSON.stringify(i.config)),
        scoringWeights: { ...i.scoringWeights },
      })),
    };
    setTemplates(saveEventTemplate(tpl));
    setTemplateName('');
    setTemplateDesc('');
    showToast(`Saved template "${name}".`);
  };

  const handleApplyTemplate = (tpl: EventTemplate) => {
    const completed = room.lineup.filter((i) => i.status === 'completed');
    const additions = tpl.lineup
      .filter((entry) => Boolean(getQuestModule(entry.questId)))
      .map((entry, idx) => ({
        instanceId: `qi_${Date.now().toString(36)}_${idx}`,
        questId: entry.questId,
        order: completed.length + idx,
        status: 'scheduled' as const,
        rounds: entry.rounds,
        config: JSON.parse(JSON.stringify(entry.config)),
        scoringWeights: { ...entry.scoringWeights },
      }));
    const next = persistAndBroadcastRoom({
      ...room,
      lineup: [...completed, ...additions],
      scoringSettings: { ...tpl.scoringSettings },
    });
    setRoom(next);
    showToast(`Loaded "${tpl.name}" (completed quests preserved).`);
  };

  const handleAddCustomFitChallenge = () => {
    if (!customFitPrompt.trim() || !customFitAnswer.trim()) return;
    const current = (room.customContent['find-your-fit'] as { challenges?: FitChallenge[] }) ?? {};
    const list = Array.isArray(current.challenges) ? current.challenges : [];
    const newItem: FitChallenge = {
      id: `custom_fit_${Date.now().toString(36)}`,
      category: customFitCat,
      type: 'short',
      prompt: customFitPrompt.trim(),
      correctAnswer: customFitAnswer.trim(),
    };
    setRoom(
      persistAndBroadcastRoom({
        ...room,
        customContent: {
          ...room.customContent,
          'find-your-fit': { ...current, challenges: [...list, newItem] },
        },
      })
    );
    setCustomFitPrompt('');
    setCustomFitAnswer('');
    showToast('Added custom Find Your Fit challenge.');
  };

  const handlePicturePerfectFileUpload = (index: 0 | 1 | 2 | 3, file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please select a valid image file.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      const img = new Image();
      img.onload = () => {
        const size = 480;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const scale = Math.max(size / img.width, size / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, size, size);
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        const compressed = canvas.toDataURL('image/jpeg', 0.8);
        setPpUrls((prev) => {
          const next = [...prev] as [string, string, string, string];
          next[index] = compressed;
          return next;
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleAddCustomPicturePerfectSet = () => {
    if (!ppTitle.trim()) {
      showToast('Add a set title first.');
      return;
    }
    if (ppUrls.some((u) => !u.trim())) {
      showToast('Provide all 4 look-alike images (upload or paste URL).');
      return;
    }
    const id = `custom_pp_${Date.now().toString(36)}`;
    const current = (room.customContent['picture-perfect'] as { sets?: PicturePerfectSet[] }) ?? {};
    const list = Array.isArray(current.sets) ? current.sets : [];
    const newSet: PicturePerfectSet = {
      id,
      title: ppTitle.trim(),
      theme: ppTheme.trim() || 'Custom Event',
      difficulty: ppDiff,
      isCustom: true,
      options: [
        { id: `${id}-opt-1`, imageUrl: ppUrls[0].trim(), label: ppLabels[0].trim() || 'Variant 1' },
        { id: `${id}-opt-2`, imageUrl: ppUrls[1].trim(), label: ppLabels[1].trim() || 'Variant 2' },
        { id: `${id}-opt-3`, imageUrl: ppUrls[2].trim(), label: ppLabels[2].trim() || 'Variant 3' },
        { id: `${id}-opt-4`, imageUrl: ppUrls[3].trim(), label: ppLabels[3].trim() || 'Variant 4' },
      ],
    };
    setRoom(
      persistAndBroadcastRoom({
        ...room,
        customContent: {
          ...room.customContent,
          'picture-perfect': { ...current, sets: [...list, newSet] },
        },
      })
    );
    setPpTitle('');
    setPpUrls(['', '', '', '']);
    setPpLabels(['', '', '', '']);
    showToast(`Added Picture Perfect set "${newSet.title}".`);
  };

  const handleSaveCustomLastBellPack = () => {
    const id = `custom_lb_${Date.now().toString(36)}`;
    const clues = lbL1Clues
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((text, idx) => ({ id: `${id}-c-${idx + 1}`, text }));

    const evidence = lbL3Evidence
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line, idx) => {
        const parts = line.split('|').map((s) => s.trim());
        const rawType = (parts[0] ?? 'verified').toLowerCase();
        const sourceType = (
          ['verified', 'outdated', 'unverified', 'opinion', 'irrelevant'].includes(rawType)
            ? rawType
            : 'verified'
        ) as LastBellPuzzlePack['lock3']['evidence'][number]['sourceType'];
        return {
          id: `${id}-e-${idx + 1}`,
          sourceType,
          timestamp: parts[1] || 'Now',
          source: parts[2] || sourceType,
          text: parts.slice(3).join(' | ') || line,
        };
      });

    const lock2Code = lbL2Digits.map((d) => d.trim()).join('');
    const pack: LastBellPuzzlePack = {
      id,
      title: lbTitle.trim(),
      theme: lbTitle.trim() || 'Custom Escape Room',
      difficulty: lbDiff,
      storyline: lbStory.trim(),
      learningOutcomes: ['Collaboration', 'Delegation', 'Critical Thinking'],
      isCustom: true,
      lock1: {
        title: 'The Missing Pieces',
        prompt: 'Combine everyone’s private clues verbally to crack the 4-digit access code.',
        clues,
        code: lbL1Code.trim(),
        hint: lbL1Hint.trim(),
      },
      lock2: {
        title: 'Divide and Conquer',
        prompt: 'Solve all four independent stations and enter the revealed digits in order (1 → 2 → 3 → 4).',
        code: lock2Code,
        hint: lbL2Hint.trim(),
        challenges: [
          { id: `${id}-p1`, type: 'logic', title: 'Logic Station', prompt: lbL2Prompts[0].trim(), answer: lbL2Answers[0].trim(), rewardDigit: lbL2Digits[0].trim() },
          { id: `${id}-p2`, type: 'visual', title: 'Visual Station', prompt: lbL2Prompts[1].trim(), answer: lbL2Answers[1].trim(), rewardDigit: lbL2Digits[1].trim() },
          { id: `${id}-p3`, type: 'word', title: 'Word Station', prompt: lbL2Prompts[2].trim(), answer: lbL2Answers[2].trim(), rewardDigit: lbL2Digits[2].trim() },
          { id: `${id}-p4`, type: 'numerical', title: 'Number Station', prompt: lbL2Prompts[3].trim(), answer: lbL2Answers[3].trim(), rewardDigit: lbL2Digits[3].trim() },
        ],
      },
      lock3: {
        title: 'The Final Decision',
        prompt: 'Weigh source reliability and timestamps to vote for the correct exit door.',
        doors: [
          { id: 'A', label: 'Door A', subtitle: 'Option A' },
          { id: 'B', label: 'Door B', subtitle: 'Option B' },
          { id: 'C', label: 'Door C', subtitle: 'Option C' },
        ],
        evidence,
        correctDoor: lbL3Door,
        explanation: lbL3Explain.trim(),
        hint: lbL3Hint.trim(),
      },
    };

    const errs = validateEscapeRoomPack(pack);
    if (errs.length > 0) {
      setLbErrors(errs);
      return;
    }

    const current = (room.customContent['the-last-bell'] as { packs?: LastBellPuzzlePack[] }) ?? {};
    const list = Array.isArray(current.packs) ? current.packs : [];
    setRoom(
      persistAndBroadcastRoom({
        ...room,
        customContent: {
          ...room.customContent,
          'the-last-bell': { ...current, packs: [...list, pack] },
        },
      })
    );
    setLbErrors([]);
    setLbTitle('');
    setLbStory('');
    setLbL1Hint('');
    setLbL2Prompts(['', '', '', '']);
    setLbL2Answers(['', '', '', '']);
    setLbL2Hint('');
    setLbL3Explain('');
    setLbL3Hint('');
    showToast(`Saved escape room pack "${pack.title}".`);
  };

  const updateActiveQuestData = (updater: (prev: Record<string, unknown>) => Record<string, unknown>) => {
    setRoom((prevRoom) => {
      if (!prevRoom || !prevRoom.activeQuestState) return prevRoom;
      const nextData = updater(prevRoom.activeQuestState.data);
      return persistAndBroadcastRoom({
        ...prevRoom,
        activeQuestState: { ...prevRoom.activeQuestState, data: nextData },
      });
    });
  };

  const handleSetQuestPhase = (phase: string, timerSec?: number | null) => {
    setRoom((prev) => (prev ? setActiveQuestPhase(prev, phase, timerSec) : prev));
  };

  const handleUpdateQuestState = (options: {
    dataUpdater?: (prev: Record<string, unknown>) => Record<string, unknown>;
    phase?: string;
    timerDurationSec?: number | null;
  }) => {
    setRoom((prev) => (prev ? updateActiveQuestState(prev, options) : prev));
  };

  const handlePauseOrResumeTimer = () => {
    setRoom((prev) => (prev ? toggleQuestPause(prev) : prev));
  };

  const handleCompleteQuest = (results: Parameters<typeof completeActiveQuest>[1]) => {
    setRoom((prev) => (prev ? completeActiveQuest(prev, results) : prev));
    sound.fanfare();
  };

  const getInitialTimerForQuest = (): number => {
    if (!activeItem || !activeMod) return 90;
    if (activeItem.questId === 'picture-perfect') return 0;
    const limits = activeItem.config.timeLimits ?? {};
    const firstPhaseId = activeMod.phases[0]?.id;
    if (firstPhaseId && typeof limits[firstPhaseId] === 'number' && limits[firstPhaseId] > 0) {
      return limits[firstPhaseId];
    }
    for (const key of ['quest', 'select', 'prep', 'step', 'allocation', 'pitch', 'challenge']) {
      if (typeof limits[key] === 'number' && limits[key] > 0) return limits[key];
    }
    return 90;
  };

  return (
    <div className="min-h-screen bg-white text-[#282339] flex flex-col">
      {/* Host Header */}
      <header className="border-b-2 border-[#282339] bg-white sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <button type="button" onClick={() => navigate('#/')} className="cursor-pointer">
              <SidequestLogo size="sm" />
            </button>
            <div className="flex items-center gap-2 text-xs font-bold">
              <span className="font-mono text-sm px-2.5 py-1 rounded-lg border-2 border-[#282339] bg-[#D9ED9D] tracking-widest">
                {room.code}
              </span>
              <span className="px-2 py-1 rounded-lg border-2 border-[#282339] bg-[#DCEAF9]">
                Live Mode
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SoundToggle />
            <a
              href={`#/display/${room.code}`}
              target="_blank"
              rel="noopener noreferrer"
              className="sq-btn bg-[#DCEAF9] px-3 py-1.5 text-xs"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Projector
            </a>
            <a
              href={`#/play/${room.code}`}
              target="_blank"
              rel="noopener noreferrer"
              className="sq-btn bg-[#E6DBFA] px-3 py-1.5 text-xs"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Join View
            </a>
            <button
              type="button"
              onClick={handleExportCsv}
              className="sq-btn bg-white px-3 py-1.5 text-xs"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center gap-2 overflow-x-auto pb-2.5">
          {([
            ['control', 'Live'],
            ['lobby', `Teams (${room.players.length})`],
            ['lineup', `Lineup (${room.lineup.filter((i) => i.status !== 'skipped').length})`],
            ['words', `Words (${(room.activeWordFolderIds ?? []).length})`],
            ['library', 'Quests'],
            ['ledger', 'Scores'],
          ] as Array<[HostTab, string]>).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-display font-bold border-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === id
                  ? 'bg-[#282339] text-white border-[#282339]'
                  : 'bg-white text-[#282339] border-transparent hover:border-[#282339]/40'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {notice && (
        <div className="fixed bottom-5 right-5 z-50 sq-card-sm bg-[#D9ED9D] px-4 py-2.5 text-sm font-bold flex items-center gap-2 sq-animate-pop">
          <Check className="w-4 h-4" /> {notice}
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* ================= TAB 1: LIVE CONTROL ================= */}
        {tab === 'control' && (
          <div className="space-y-6">
            {/* Stage Switcher Bar */}
            <div className="sq-card p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-0.5">
                <div className="text-xs font-bold uppercase tracking-wider text-[#7655B5]">
                  Projector Screen Stage
                </div>
                <div className="font-display font-extrabold text-xl capitalize">
                  {room.stage.replace('_', ' ')}
                  {activeMod ? ` · ${activeMod.name}` : ''}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {room.stage === 'quest_active' && room.activeQuestState && (
                  <>
                    <CountdownTimer
                      endsAt={room.activeQuestState.timer.endsAt}
                      paused={room.activeQuestState.timer.paused}
                      pausedRemainingMs={room.activeQuestState.timer.pausedRemainingMs}
                      size="sm"
                    />
                    <button
                      type="button"
                      onClick={handlePauseOrResumeTimer}
                      className="sq-btn bg-[#FAF0B8] px-3 py-1.5 text-xs"
                    >
                      {room.activeQuestState.timer.paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                      {room.activeQuestState.timer.paused ? 'Resume' : 'Pause'}
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setRoom(setRoomStage(room, 'lobby'))}
                  className={`sq-btn px-3 py-1.5 text-xs ${room.stage === 'lobby' ? 'bg-[#D9ED9D]' : 'bg-white'}`}
                >
                  Lobby
                </button>
                <button
                  type="button"
                  onClick={() => setRoom(setRoomStage(room, 'leaderboard'))}
                  className={`sq-btn px-3 py-1.5 text-xs ${room.stage === 'leaderboard' ? 'bg-[#D9ED9D]' : 'bg-white'}`}
                >
                  Leaderboard
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRoom(persistAndBroadcastRoom({ ...room, stage: 'finale', finaleRevealStep: 0 }));
                  }}
                  className={`sq-btn px-3 py-1.5 text-xs ${room.stage === 'finale' ? 'bg-[#EAAE71]' : 'bg-white'}`}
                >
                  <Trophy className="w-3.5 h-3.5" /> Finale
                </button>
              </div>
            </div>

            {/* Quick Event Summary Strip */}
            {(room.stage === 'lobby' || room.stage === 'leaderboard' || room.stage === 'quest_intro') && (() => {
              const activeFolders = getActiveWordFolders(room);
              const activeWordsCount = getActiveEventWords(room).length;
              const teamCheck = validateTeamsForQuest(room, MIN_TEAM_SIZE);
              return (
                <div className="grid sm:grid-cols-3 gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => setTab('lobby')}
                    className={`sq-card-sm p-3.5 text-left cursor-pointer hover:-translate-y-0.5 transition-transform ${
                      teamCheck.ok ? 'bg-[#D9ED9D]/45' : 'bg-[#FAF0B8]/60'
                    }`}
                  >
                    <div className="font-bold uppercase tracking-wider text-[#282339]/65">1. Teams</div>
                    <div className="font-display font-extrabold text-base">
                      {room.players.length} players · {room.teams.length} teams
                    </div>
                    <div className="text-[11px] font-bold text-[#282339]/75">
                      {teamCheck.ok ? 'Ready to start ✓' : `Need ${MIN_TEAM_SIZE}+ per team`}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTab('words')}
                    className="sq-card-sm p-3.5 text-left bg-[#E6DBFA]/45 cursor-pointer hover:-translate-y-0.5 transition-transform"
                  >
                    <div className="font-bold uppercase tracking-wider text-[#282339]/65">2. Custom Word Folders</div>
                    <div className="font-display font-extrabold text-base">
                      {activeFolders.length > 0 ? `${activeFolders.length} active (${activeWordsCount} words)` : 'Default words only'}
                    </div>
                    <div className="text-[11px] font-bold text-[#7655B5] truncate">
                      {activeFolders.length > 0
                        ? activeFolders.map((f) => f.name).join(', ')
                        : 'Click to pick custom folders →'}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTab('lineup')}
                    className="sq-card-sm p-3.5 text-left bg-[#DCEAF9]/55 cursor-pointer hover:-translate-y-0.5 transition-transform"
                  >
                    <div className="font-bold uppercase tracking-wider text-[#282339]/65">3. Next Quest</div>
                    <div className="font-display font-extrabold text-base truncate">
                      {nextScheduled ? getQuestModule(nextScheduled.questId)?.name : 'All quests done!'}
                    </div>
                    <div className="text-[11px] font-bold text-[#282339]/75">
                      {room.lineup.filter((i) => i.status === 'scheduled').length} remaining in lineup
                    </div>
                  </button>
                </div>
              );
            })()}

            {/* Quest Intro Controls */}
            {room.stage === 'quest_intro' && activeMod && activeItem && (() => {
              const teamCheck = validateTeamsForQuest(room, MIN_TEAM_SIZE);
              return (
                <div className="sq-card p-6 space-y-4" style={{ backgroundColor: activeMod.visualIdentity.pastelBg }}>
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-2 max-w-2xl">
                      <p className="text-xs font-bold uppercase tracking-wider text-[#282339]/70">
                        Previewing on Projector (Skill Unlocked hidden until end)
                      </p>
                      <h2 className="text-3xl font-display font-extrabold">{activeMod.name}</h2>
                      <ul className="space-y-1 text-sm font-medium list-disc pl-5">
                        {activeMod.instructions.map((ins) => (
                          <li key={ins}>{ins}</li>
                        ))}
                      </ul>
                      {!teamCheck.ok && (
                        <div className="mt-3 p-3 rounded-xl border-2 border-[#282339] bg-[#F8DCD6] text-xs font-bold space-y-1">
                          <div>
                            Minimum {MIN_TEAM_SIZE} players per team required before starting.
                            {teamCheck.underfilledTeams.length > 0 && (
                              <> Need more players in: {teamCheck.underfilledTeams.map((u) => `${u.team.name} (${u.count})`).join(', ')}.</>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                    <div className="flex flex-col gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={!teamCheck.ok}
                        onClick={() => {
                          setRoom((prev) => (prev ? launchActiveQuest(prev, getInitialTimerForQuest()) : prev));
                          sound.success();
                        }}
                        className="sq-btn bg-[#7655B5] text-white px-6 py-3 text-base disabled:opacity-50"
                      >
                        <Play className="w-5 h-5" /> Start Quest Live!
                      </button>
                      {!teamCheck.ok && (
                        <button
                          type="button"
                          onClick={() => setTab('lobby')}
                          className="sq-btn bg-[#FAF0B8] px-4 py-2 text-xs"
                        >
                          <Users className="w-4 h-4" /> Reorganize Teams
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setTab('lineup')}
                        className="sq-btn bg-white px-4 py-2 text-xs"
                      >
                        Choose Different Quest
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Active Modular Quest Host Interface */}
            {room.stage === 'quest_active' && activeMod && activeItem && room.activeQuestState && (
              <div className="space-y-6">
                <activeMod.HostView
                  room={room}
                  lineupItem={activeItem}
                  questState={room.activeQuestState}
                  updateQuestData={updateActiveQuestData}
                  setQuestPhase={handleSetQuestPhase}
                  updateQuestState={handleUpdateQuestState}
                  pauseOrResumeTimer={handlePauseOrResumeTimer}
                  completeQuest={handleCompleteQuest}
                  isHost
                />
              </div>
            )}

            {/* Quest Results Controls */}
            {room.stage === 'quest_results' && (
              <div className="sq-card p-6 bg-[#D9ED9D] flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#282339]/70">
                    Quest Results & Skill Unlocked Visible on Display
                  </p>
                  <h3 className="text-2xl font-display font-extrabold">
                    XP Awarded to Ledger! Ready for what’s next?
                  </h3>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setRoom(setRoomStage(room, 'leaderboard'))}
                    className="sq-btn bg-white px-4 py-2.5 text-sm"
                  >
                    Show Leaderboard
                  </button>
                  {nextScheduled ? (
                    <button
                      type="button"
                      onClick={() => setRoom(prepareQuestIntro(room, nextScheduled.instanceId))}
                      className="sq-btn bg-[#7655B5] text-white px-5 py-2.5 text-sm"
                    >
                      Next: {getQuestModule(nextScheduled.questId)?.name}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setRoom(persistAndBroadcastRoom({ ...room, stage: 'finale', finaleRevealStep: 0 }))}
                      className="sq-btn bg-[#EAAE71] px-5 py-2.5 text-sm"
                    >
                      <Trophy className="w-4 h-4" /> Start Grand Finale Reveal
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Grand Finale Reveal Stepper */}
            {room.stage === 'finale' && (
              <div className="sq-card p-6 bg-[#FAF0B8] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display font-extrabold text-2xl">Grand Finale Podium Control</h3>
                    <p className="text-sm text-[#282339]/75">
                      Reveal places one by one on the projector screen! Step {room.finaleRevealStep}/3
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {[
                      [1, 'Reveal 3rd Place'],
                      [2, 'Reveal 2nd Place'],
                      [3, 'Reveal Quest Masters + Confetti'],
                    ].map(([step, label]) => (
                      <button
                        key={step as number}
                        type="button"
                        onClick={() => {
                          setRoom(persistAndBroadcastRoom({ ...room, finaleRevealStep: step as number }));
                          sound.fanfare();
                        }}
                        className={`sq-btn px-4 py-2 text-sm ${
                          room.finaleRevealStep >= (step as number) ? 'bg-[#D9ED9D]' : 'bg-white'
                        }`}
                      >
                        {label as string}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Between-Quest Launcher (always available in lobby / leaderboard) */}
            {(room.stage === 'lobby' || room.stage === 'leaderboard') && (
              <div className="grid lg:grid-cols-3 gap-5">
                <div className="lg:col-span-2 sq-card p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display font-extrabold text-xl">Upcoming Quests</h3>
                    <button
                      type="button"
                      onClick={() => setTab('lineup')}
                      className="text-xs font-bold text-[#7655B5] hover:underline cursor-pointer"
                    >
                      Edit Lineup →
                    </button>
                  </div>

                  {nextScheduled && (
                    <div className="p-4 rounded-xl border-2 border-[#282339] flex flex-wrap items-center justify-between gap-3" style={{ backgroundColor: getQuestModule(nextScheduled.questId)?.visualIdentity.pastelBg }}>
                      <div>
                        <div className="text-xs font-bold uppercase tracking-wider text-[#282339]/70">
                          Up Next
                        </div>
                        <div className="font-display font-extrabold text-2xl">
                          {getQuestModule(nextScheduled.questId)?.name}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setRoom(prepareQuestIntro(room, nextScheduled.instanceId))}
                        className="sq-btn bg-[#7655B5] text-white px-5 py-2.5 text-sm"
                      >
                        <Play className="w-4 h-4" /> Introduce Quest
                      </button>
                    </div>
                  )}

                  <div className="space-y-2">
                    {room.lineup.map((item) => {
                      const mod = getQuestModule(item.questId);
                      return (
                        <div key={item.instanceId} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border-2 border-[#282339]/20 bg-white">
                          <div className="flex items-center gap-3">
                            <span
                              className="w-4 h-4 rounded border-2 border-[#282339] shrink-0"
                              style={{ backgroundColor: mod?.visualIdentity.pastelBg }}
                            />
                            <span className="font-display font-bold">{mod?.name ?? item.questId}</span>
                            <span className="text-xs font-bold text-[#282339]/60 capitalize">
                              {item.status}
                            </span>
                          </div>
                          {item.status !== 'completed' && (
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => setRoom(skipQuestInLineup(room, item.instanceId))}
                                className="sq-btn bg-white px-2.5 py-1 text-xs"
                              >
                                <SkipForward className="w-3.5 h-3.5" />
                                {item.status === 'skipped' ? 'Restore' : 'Skip'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setRoom(prepareQuestIntro(room, item.instanceId))}
                                className="sq-btn bg-[#D9ED9D] px-3 py-1 text-xs"
                              >
                                Start Now
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Live Standings Mini-Card */}
                <div className="sq-card p-5 space-y-3">
                  <h3 className="font-display font-extrabold text-xl">Live Standings</h3>
                  <div className="space-y-2">
                    {leaderboard.map((row) => (
                      <div key={row.team.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl border-2 border-[#282339]">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono font-bold text-xs w-5 text-[#282339]/60">#{row.rank}</span>
                          <span
                            className="w-6 h-6 rounded border-2 border-[#282339] flex items-center justify-center text-xs font-bold shrink-0"
                            style={{ backgroundColor: row.team.color }}
                          >
                            {row.team.symbol}
                          </span>
                          <span className="font-display font-bold text-sm truncate">{row.team.name}</span>
                        </div>
                        <span className="font-mono font-extrabold text-sm tabular-nums">{row.totalXp} XP</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 2: LOBBY & TEAMS ================= */}
        {tab === 'lobby' && (
          <div className="grid lg:grid-cols-3 gap-6">
            <div className="sq-card p-5 space-y-4">
              <div className="text-center space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[#7655B5]">Join Room</p>
                <div className="font-mono font-extrabold text-4xl tracking-widest">{room.code}</div>
                <div className="flex justify-center pt-1">
                  <QrCodeDisplay value={joinUrl} size={170} />
                </div>
                <p className="text-[11px] font-mono text-[#282339]/60 break-all">{joinUrl}</p>
              </div>

              <div className="space-y-2 pt-2 border-t-2 border-[#282339]/15">
                <button
                  type="button"
                  onClick={() => setRoom(persistAndBroadcastRoom({ ...room, locked: !room.locked }))}
                  className={`sq-btn w-full py-2.5 text-sm ${room.locked ? 'bg-[#F8DCD6]' : 'bg-white'}`}
                >
                  {room.locked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                  {room.locked ? 'Room Locked (Click to Unlock)' : 'Lock Room Joining'}
                </button>
                <button
                  type="button"
                  onClick={() => setRoom(persistAndBroadcastRoom({ ...room, revealUpcomingQuests: !room.revealUpcomingQuests }))}
                  className={`sq-btn w-full py-2.5 text-sm ${room.revealUpcomingQuests ? 'bg-[#D9ED9D]' : 'bg-white'}`}
                >
                  {room.revealUpcomingQuests ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  {room.revealUpcomingQuests ? 'Upcoming Quests Visible' : 'Hide Upcoming Quests'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRoom(randomlyAssignTeams(room));
                    showToast('Randomly distributed all players into teams.');
                  }}
                  className="sq-btn w-full bg-[#E6DBFA] py-2.5 text-sm"
                >
                  <Shuffle className="w-4 h-4" />
                  Shuffle Players Into Teams
                </button>
              </div>
            </div>

            <div className="lg:col-span-2 space-y-5">
              {/* Team Builder */}
              <div className="sq-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display font-extrabold text-xl">Teams ({room.teams.length})</h3>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newTeamName}
                      onChange={(e) => setNewTeamName(e.target.value)}
                      placeholder="New team name"
                      className="sq-input py-1.5 text-sm w-44"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setRoom(addTeam(room, newTeamName));
                        setNewTeamName('');
                      }}
                      className="sq-btn bg-[#D9ED9D] px-3.5 py-1.5 text-sm"
                    >
                      <Plus className="w-4 h-4" /> Add
                    </button>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  {room.teams.map((t) => {
                    const members = room.players.filter((p) => p.teamId === t.id);
                    return (
                      <div key={t.id} className="sq-card-sm p-3.5 space-y-2.5">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-8 h-8 rounded-lg border-2 border-[#282339] flex items-center justify-center font-bold shrink-0"
                            style={{ backgroundColor: t.color }}
                          >
                            {t.symbol}
                          </span>
                          <input
                            type="text"
                            value={t.name}
                            onChange={(e) => setRoom(updateTeam(room, t.id, { name: e.target.value }))}
                            aria-label="Team name"
                            className="font-display font-bold text-sm bg-transparent border-b border-transparent focus:border-[#7655B5] focus:outline-none flex-1 min-w-0"
                          />
                          <button
                            type="button"
                            onClick={() => setRoom(removeTeam(room, t.id))}
                            aria-label={`Remove ${t.name}`}
                            className="p-1 text-[#282339]/50 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex gap-1">
                            {TEAM_COLORS.map((hex) => (
                              <button
                                key={hex}
                                type="button"
                                onClick={() => setRoom(updateTeam(room, t.id, { color: hex }))}
                                className={`w-5 h-5 rounded-full border border-[#282339] cursor-pointer ${t.color === hex ? 'ring-2 ring-[#7655B5] ring-offset-1' : ''}`}
                                style={{ backgroundColor: hex }}
                                aria-label={`Set color ${hex}`}
                              />
                            ))}
                          </div>
                          <span className="text-xs font-mono font-bold">{members.length} players</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Player Roster with Manual Move */}
              <div className="sq-card p-5 space-y-3">
                <h3 className="font-display font-extrabold text-xl">
                  Connected Players ({room.players.length})
                </h3>
                <div className="max-h-80 overflow-y-auto divide-y divide-[#282339]/10">
                  {room.players.length === 0 ? (
                    <p className="text-sm text-[#282339]/60 py-6 text-center">
                      No players joined yet. Share room code <span className="font-mono font-bold">{room.code}</span> or click “Simulate 40 Players”.
                    </p>
                  ) : (
                    room.players.map((p) => (
                      <div key={p.id} className="py-2 flex items-center justify-between gap-3">
                        <div className="text-sm font-bold truncate">
                          {p.name}
                          {p.isSimulated && <span className="text-xs font-normal text-[#282339]/50 ml-1.5">(sim)</span>}
                        </div>
                        <select
                          value={p.teamId ?? ''}
                          onChange={(e) => setRoom(movePlayerToTeam(room, p.id, e.target.value || null))}
                          aria-label={`Assign team for ${p.name}`}
                          className="text-xs font-bold border-2 border-[#282339] rounded-lg px-2 py-1 bg-white"
                        >
                          <option value="">Unassigned</option>
                          {room.teams.map((t) => (
                            <option key={t.id} value={t.id}>{t.name}</option>
                          ))}
                        </select>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 3: EVENT LINEUP (DRAG & DROP + TEMPLATES) ================= */}
        {tab === 'lineup' && (
          <div className="grid lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 sq-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display font-extrabold text-xl">Custom Event Lineup</h3>
                  <p className="text-xs text-[#282339]/70">
                    Drag & drop (or use arrows) to reorder. Estimated duration:{' '}
                    <strong className="font-mono">{estimatedTotalMin} min</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('words')}
                  className="sq-btn bg-[#E6DBFA] px-3 py-1.5 text-xs"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  Word Folders ({(room.activeWordFolderIds ?? []).length} active)
                </button>
              </div>

              <div className="space-y-3">
                {room.lineup.map((item, idx) => {
                  const mod = getQuestModule(item.questId);
                  if (!mod) return null;
                  const canEdit = item.status !== 'completed';
                  return (
                    <div
                      key={item.instanceId}
                      draggable={canEdit}
                      onDragStart={() => setDragIdx(idx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (dragIdx !== null && dragIdx !== idx) {
                          setRoom(reorderLineup(room, dragIdx, idx));
                        }
                        setDragIdx(null);
                      }}
                      className="sq-card-sm p-4 space-y-3"
                      style={{ backgroundColor: item.status === 'skipped' ? '#F3F1F7' : mod.visualIdentity.pastelBg }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <GripVertical className="w-5 h-5 text-[#282339]/50 cursor-grab shrink-0" />
                          <div>
                            <div className="font-display font-extrabold text-lg leading-tight">
                              {idx + 1}. {mod.name}
                            </div>
                            <div className="text-xs font-bold text-[#282339]/70 capitalize">
                              {item.status} · {mod.estimatedDurationMin} min est. · {mod.categories.join(', ')}
                            </div>
                          </div>
                        </div>

                        {canEdit && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => setRoom(reorderLineup(room, idx, idx - 1))}
                              className="sq-btn bg-white p-1.5"
                              aria-label="Move up"
                            >
                              <ArrowUp className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === room.lineup.length - 1}
                              onClick={() => setRoom(reorderLineup(room, idx, idx + 1))}
                              className="sq-btn bg-white p-1.5"
                              aria-label="Move down"
                            >
                              <ArrowDown className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setRoom(skipQuestInLineup(room, item.instanceId))}
                              className="sq-btn bg-white px-2.5 py-1.5 text-xs"
                            >
                              {item.status === 'skipped' ? 'Restore' : 'Skip'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setRoom(removeQuestFromLineup(room, item.instanceId))}
                              className="sq-btn bg-[#F8DCD6] p-1.5"
                              aria-label="Remove quest"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>

                      {canEdit && (
                        <div className="flex flex-wrap items-center gap-3 text-xs font-bold bg-white/80 p-2.5 rounded-xl border-2 border-[#282339]/20">
                          <label className="flex items-center gap-1.5">
                            Rounds:
                            <input
                              type="number"
                              min={1}
                              max={12}
                              value={item.rounds}
                              onChange={(e) =>
                                setRoom(updateLineupItem(room, item.instanceId, { rounds: Math.max(1, Number(e.target.value)) }))
                              }
                              className="w-14 border-2 border-[#282339] rounded px-1.5 py-0.5 bg-white font-mono"
                            />
                          </label>
                          {Object.entries(item.config.timeLimits ?? {}).map(([k, val]) => (
                            <label key={k} className="flex items-center gap-1.5 capitalize">
                              {k}:
                              <input
                                type="number"
                                min={10}
                                max={5000}
                                value={Number(val)}
                                onChange={(e) =>
                                  setRoom(
                                    updateLineupItem(room, item.instanceId, {
                                      config: {
                                        ...item.config,
                                        timeLimits: {
                                          ...item.config.timeLimits,
                                          [k]: Math.max(1, Number(e.target.value)),
                                        },
                                      },
                                    })
                                  )
                                }
                                className="w-16 border-2 border-[#282339] rounded px-1.5 py-0.5 bg-white font-mono"
                              />
                            </label>
                          ))}
                          {item.questId === 'the-last-bell' && (
                            <>
                              <label className="flex items-center gap-1.5">
                                Puzzle Pack:
                                <select
                                  value={String(item.config.packId ?? 'pack-campus-after-hours')}
                                  onChange={(e) =>
                                    setRoom(
                                      updateLineupItem(room, item.instanceId, {
                                        config: { ...item.config, packId: e.target.value },
                                      })
                                    )
                                  }
                                  className="border-2 border-[#282339] rounded px-1.5 py-0.5 bg-white"
                                >
                                  {getAllLastBellPacks(room.customContent['the-last-bell']).map((pk) => (
                                    <option key={pk.id} value={pk.id}>{pk.title}</option>
                                  ))}
                                </select>
                              </label>
                              <label className="flex items-center gap-1.5">
                                Hints:
                                <select
                                  value={item.config.hintsEnabled === false ? 'off' : 'on'}
                                  onChange={(e) =>
                                    setRoom(
                                      updateLineupItem(room, item.instanceId, {
                                        config: { ...item.config, hintsEnabled: e.target.value === 'on' },
                                      })
                                    )
                                  }
                                  className="border-2 border-[#282339] rounded px-1.5 py-0.5 bg-white"
                                >
                                  <option value="on">Enabled</option>
                                  <option value="off">Disabled</option>
                                </select>
                              </label>
                              <label className="flex items-center gap-1.5">
                                Retry(s):
                                <input
                                  type="number"
                                  min={0}
                                  value={Number(item.config.retryCooldownSec ?? 15)}
                                  onChange={(e) =>
                                    setRoom(
                                      updateLineupItem(room, item.instanceId, {
                                        config: { ...item.config, retryCooldownSec: Math.max(0, Number(e.target.value)) },
                                      })
                                    )
                                  }
                                  className="w-14 border-2 border-[#282339] rounded px-1.5 py-0.5 bg-white font-mono"
                                />
                              </label>
                              <label className="flex items-center gap-1.5">
                                Door Penalty(s):
                                <input
                                  type="number"
                                  min={0}
                                  value={Number(item.config.wrongDoorPenaltySec ?? 30)}
                                  onChange={(e) =>
                                    setRoom(
                                      updateLineupItem(room, item.instanceId, {
                                        config: { ...item.config, wrongDoorPenaltySec: Math.max(0, Number(e.target.value)) },
                                      })
                                    )
                                  }
                                  className="w-14 border-2 border-[#282339] rounded px-1.5 py-0.5 bg-white font-mono"
                                />
                              </label>
                            </>
                          )}
                          {item.questId === 'picture-perfect' && (
                            <label className="flex items-center gap-1.5">
                              Difficulty:
                              <select
                                value={String(item.config.difficulty ?? 'all')}
                                onChange={(e) =>
                                  setRoom(
                                    updateLineupItem(room, item.instanceId, {
                                      config: { ...item.config, difficulty: e.target.value },
                                    })
                                  )
                                }
                                className="border-2 border-[#282339] rounded px-1.5 py-0.5 bg-white"
                              >
                                <option value="all">All Levels</option>
                                <option value="easy">Easy</option>
                                <option value="medium">Medium</option>
                                <option value="hard">Hard</option>
                              </select>
                            </label>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="pt-2 border-t-2 border-[#282339]/15 flex flex-wrap gap-2">
                {allQuests
                  .filter((q) => !room.disabledQuestIds.includes(q.id))
                  .map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => {
                        setRoom(addQuestToLineup(room, q.id));
                        showToast(`Added "${q.name}" to event lineup.`);
                      }}
                      className="sq-btn bg-white px-3 py-1.5 text-xs"
                    >
                      <Plus className="w-3.5 h-3.5" /> {q.name}
                    </button>
                  ))}
              </div>
            </div>

            {/* Event Templates */}
            <div className="space-y-4">
              <div className="sq-card p-5 space-y-3">
                <h3 className="font-display font-extrabold text-lg">Save as Event Template</h3>
                <input
                  type="text"
                  value={templateName}
                  onChange={(e) => setTemplateName(e.target.value)}
                  placeholder="e.g. Orientation Night 2027"
                  className="sq-input text-sm"
                />
                <input
                  type="text"
                  value={templateDesc}
                  onChange={(e) => setTemplateDesc(e.target.value)}
                  placeholder="Short description"
                  className="sq-input text-sm"
                />
                <button
                  type="button"
                  onClick={handleSaveTemplate}
                  disabled={!templateName.trim()}
                  className="sq-btn w-full bg-[#7655B5] text-white py-2 text-sm"
                >
                  Save Current Lineup
                </button>
              </div>

              <div className="sq-card p-5 space-y-3">
                <h3 className="font-display font-extrabold text-lg">Reusable Templates</h3>
                <div className="space-y-2.5 max-h-[420px] overflow-y-auto">
                  {templates.map((tpl) => (
                    <div key={tpl.id} className="p-3 rounded-xl border-2 border-[#282339] bg-white space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-display font-bold text-sm">{tpl.name}</div>
                          <div className="text-[11px] text-[#282339]/70">{tpl.description}</div>
                        </div>
                        {!tpl.isBuiltIn && (
                          <button
                            type="button"
                            onClick={() => setTemplates(deleteEventTemplate(tpl.id))}
                            className="p-1 text-[#282339]/50 hover:text-red-600 cursor-pointer"
                            aria-label={`Delete ${tpl.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-bold text-[#7655B5]">
                          {tpl.lineup.length} quests
                        </span>
                        <button
                          type="button"
                          onClick={() => handleApplyTemplate(tpl)}
                          className="sq-btn bg-[#D9ED9D] px-2.5 py-1 text-xs"
                        >
                          Apply Template
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB: CUSTOM WORD FOLDERS ================= */}
        {tab === 'words' && (() => {
          const allKnownFolders: CustomWordFolder[] = (() => {
            const byId = new Map<string, CustomWordFolder>();
            for (const f of room.wordFolders ?? []) byId.set(f.id, f);
            for (const f of wordFolders) byId.set(f.id, f);
            return Array.from(byId.values()).sort((a, b) => b.updatedAt - a.updatedAt);
          })();
          const activeIdSet = new Set(room.activeWordFolderIds ?? []);
          const selectedFolder =
            allKnownFolders.find((f) => f.id === selectedFolderId) ?? allKnownFolders[0] ?? null;
          const activeWordTotal = getActiveEventWords({
            wordFolders: allKnownFolders,
            activeWordFolderIds: Array.from(activeIdSet),
          }).length;

          const syncFoldersToRoom = (nextFolders: CustomWordFolder[], nextActiveIds: string[]) => {
            setWordFolders(nextFolders);
            setRoom(setRoomActiveWordFolders(room, nextFolders, nextActiveIds));
          };

          const handleCreateFolder = () => {
            const name = newFolderName.trim();
            if (!name) return;
            const created: CustomWordFolder = {
              id: generateId('wf'),
              name,
              description: newFolderDesc.trim() || undefined,
              words: [],
              createdAt: Date.now(),
              updatedAt: Date.now(),
            };
            const next = upsertWordFolder(created);
            setNewFolderName('');
            setNewFolderDesc('');
            setSelectedFolderId(created.id);
            setRenameFolderInput(created.name);
            // Auto-select newly created folder for this event
            syncFoldersToRoom(next, [...Array.from(activeIdSet), created.id]);
            showToast(`Created folder "${created.name}" and activated it for this event.`);
          };

          const handleToggleFolderForEvent = (folderId: string) => {
            const nextActive = new Set(activeIdSet);
            if (nextActive.has(folderId)) nextActive.delete(folderId);
            else nextActive.add(folderId);
            syncFoldersToRoom(allKnownFolders, Array.from(nextActive));
          };

          const handleAddWordsToSelected = () => {
            if (!selectedFolder) return;
            const parsed = parseWordList(bulkWordsInput);
            if (parsed.length === 0) return;
            const existingKeys = new Set(selectedFolder.words.map((w) => w.toLowerCase()));
            const added = parsed.filter((w) => !existingKeys.has(w.toLowerCase()));
            const updated: CustomWordFolder = {
              ...selectedFolder,
              words: [...selectedFolder.words, ...added],
              updatedAt: Date.now(),
            };
            const next = upsertWordFolder(updated);
            setBulkWordsInput('');
            syncFoldersToRoom(next, Array.from(activeIdSet));
            showToast(`Added ${added.length} word${added.length === 1 ? '' : 's'} to "${updated.name}".`);
          };

          const handleRemoveWord = (wordToRemove: string) => {
            if (!selectedFolder) return;
            const updated: CustomWordFolder = {
              ...selectedFolder,
              words: selectedFolder.words.filter((w) => w !== wordToRemove),
              updatedAt: Date.now(),
            };
            const next = upsertWordFolder(updated);
            syncFoldersToRoom(next, Array.from(activeIdSet));
          };

          const handleRenameSelected = () => {
            if (!selectedFolder || !renameFolderInput.trim()) return;
            const updated: CustomWordFolder = {
              ...selectedFolder,
              name: renameFolderInput.trim(),
              updatedAt: Date.now(),
            };
            const next = upsertWordFolder(updated);
            syncFoldersToRoom(next, Array.from(activeIdSet));
            showToast(`Renamed folder to "${updated.name}".`);
          };

          const handleDeleteFolder = (folderId: string) => {
            const target = allKnownFolders.find((f) => f.id === folderId);
            const next = deleteWordFolder(folderId);
            const nextActive = Array.from(activeIdSet).filter((id) => id !== folderId);
            syncFoldersToRoom(next, nextActive);
            if (selectedFolderId === folderId) setSelectedFolderId(null);
            if (target) showToast(`Deleted folder "${target.name}".`);
          };

          return (
            <div className="space-y-5">
              <div className="sq-card p-5 bg-[#E6DBFA]/40 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1 max-w-2xl">
                  <h2 className="font-display font-extrabold text-2xl">Custom Word Folders</h2>
                  <p className="text-xs font-medium text-[#282339]/80">
                    Organize your custom words into folders, then check <strong>one or more folders</strong> to use for this event.
                    Active words automatically appear in <strong>Find Your Fit</strong> (as creative prompts),{' '}
                    <strong>Bad Ideas Inc.</strong> (as products to pitch), and <strong>The Last Bell</strong> (as Lock 2 word puzzles).
                  </p>
                </div>
                <div className="px-4 py-2.5 rounded-xl border-2 border-[#282339] bg-white text-center shrink-0">
                  <div className="font-mono font-extrabold text-xl text-[#7655B5]">{activeIdSet.size}</div>
                  <div className="text-[11px] font-bold text-[#282339]/70">
                    Active Folder{activeIdSet.size === 1 ? '' : 's'} · {activeWordTotal} words
                  </div>
                </div>
              </div>

              <div className="grid lg:grid-cols-3 gap-5">
                {/* Left Column: Create + Select Active Folders */}
                <div className="space-y-4">
                  <div className="sq-card p-4 space-y-2.5 bg-white">
                    <h3 className="font-display font-extrabold text-base flex items-center gap-1.5">
                      <FolderPlus className="w-4 h-4 text-[#7655B5]" /> Create New Folder
                    </h3>
                    <input
                      type="text"
                      value={newFolderName}
                      onChange={(e) => setNewFolderName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleCreateFolder();
                      }}
                      placeholder="Folder name (e.g. Tech Fest, Inside Jokes)"
                      className="sq-input text-sm"
                    />
                    <input
                      type="text"
                      value={newFolderDesc}
                      onChange={(e) => setNewFolderDesc(e.target.value)}
                      placeholder="Short note (optional)"
                      className="sq-input text-sm"
                    />
                    <button
                      type="button"
                      onClick={handleCreateFolder}
                      disabled={!newFolderName.trim()}
                      className="sq-btn w-full bg-[#7655B5] text-white py-2 text-sm disabled:opacity-50"
                    >
                      <Plus className="w-4 h-4" /> Create Folder
                    </button>
                  </div>

                  <div className="sq-card p-4 space-y-2.5 bg-white">
                    <h3 className="font-display font-extrabold text-base">
                      Folders for This Event ({allKnownFolders.length})
                    </h3>
                    {allKnownFolders.length === 0 ? (
                      <p className="text-xs text-[#282339]/65">
                        No folders yet. Create your first folder above to add custom event words.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {allKnownFolders.map((folder) => {
                          const isChecked = activeIdSet.has(folder.id);
                          const isSelected = selectedFolder?.id === folder.id;
                          return (
                            <div
                              key={folder.id}
                              onClick={() => {
                                setSelectedFolderId(folder.id);
                                setRenameFolderInput(folder.name);
                              }}
                              className={`p-3 rounded-xl border-2 cursor-pointer transition-colors ${
                                isSelected
                                  ? 'border-[#282339] bg-[#FAF0B8]/55'
                                  : isChecked
                                    ? 'border-[#282339] bg-[#D9ED9D]/40'
                                    : 'border-[#282339]/25 bg-[#F3F1F7]/50 hover:border-[#282339]/60'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <label
                                  className="flex items-start gap-2.5 cursor-pointer min-w-0 flex-1"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={() => handleToggleFolderForEvent(folder.id)}
                                    className="mt-1 w-4 h-4 accent-[#7655B5] shrink-0"
                                  />
                                  <div className="min-w-0">
                                    <div className="font-display font-extrabold text-sm truncate">
                                      {folder.name}
                                    </div>
                                    <div className="text-[11px] font-bold text-[#282339]/70">
                                      {folder.words.length} word{folder.words.length === 1 ? '' : 's'}
                                      {isChecked ? ' · Active ✓' : ''}
                                    </div>
                                  </div>
                                </label>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteFolder(folder.id);
                                  }}
                                  className="p-1 rounded hover:bg-[#F8DCD6] cursor-pointer"
                                  aria-label={`Delete ${folder.name}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5 text-[#B42318]" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Column: Edit Selected Folder Words */}
                <div className="lg:col-span-2 sq-card p-5 bg-white space-y-4">
                  {!selectedFolder ? (
                    <div className="py-12 text-center space-y-2 text-[#282339]/65">
                      <FolderOpen className="w-10 h-10 mx-auto text-[#7655B5]/60" />
                      <p className="font-display font-bold text-lg">Create or pick a folder</p>
                      <p className="text-xs">
                        Paste words separated by commas or new lines. You can combine multiple folders for one event!
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#282339]/10 pb-3">
                        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
                          <input
                            type="text"
                            value={renameFolderInput || selectedFolder.name}
                            onChange={(e) => setRenameFolderInput(e.target.value)}
                            className="sq-input text-base font-display font-extrabold max-w-xs"
                          />
                          <button
                            type="button"
                            onClick={handleRenameSelected}
                            className="sq-btn bg-white px-3 py-1.5 text-xs"
                          >
                            Rename
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleFolderForEvent(selectedFolder.id)}
                          className={`sq-btn px-3.5 py-1.5 text-xs ${
                            activeIdSet.has(selectedFolder.id) ? 'bg-[#D9ED9D]' : 'bg-[#F3F1F7]'
                          }`}
                        >
                          {activeIdSet.has(selectedFolder.id) ? '✓ Active for This Event' : 'Activate for This Event'}
                        </button>
                      </div>

                      <div className="space-y-2">
                        <label className="block text-xs font-bold uppercase tracking-wider text-[#7655B5]">
                          Add Words (comma or new-line separated)
                        </label>
                        <textarea
                          rows={3}
                          value={bulkWordsInput}
                          onChange={(e) => setBulkWordsInput(e.target.value)}
                          placeholder="e.g. Hologram, Canteen Coffee, Drone Taxi, Midnight Quiz..."
                          className="sq-input text-sm"
                        />
                        <button
                          type="button"
                          onClick={handleAddWordsToSelected}
                          disabled={!bulkWordsInput.trim()}
                          className="sq-btn bg-[#7655B5] text-white px-4 py-2 text-xs disabled:opacity-50"
                        >
                          <Plus className="w-3.5 h-3.5" /> Add Words to “{selectedFolder.name}”
                        </button>
                      </div>

                      <div className="space-y-2 pt-2">
                        <div className="text-xs font-bold uppercase tracking-wider text-[#282339]/65">
                          Words in this folder ({selectedFolder.words.length})
                        </div>
                        {selectedFolder.words.length === 0 ? (
                          <p className="text-xs text-[#282339]/60">No words added yet.</p>
                        ) : (
                          <div className="flex flex-wrap gap-2 max-h-[300px] overflow-y-auto p-1">
                            {selectedFolder.words.map((word) => (
                              <span
                                key={word}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border-2 border-[#282339] bg-[#F3F1F7] text-xs font-bold"
                              >
                                {word}
                                <button
                                  type="button"
                                  onClick={() => handleRemoveWord(word)}
                                  className="hover:text-[#B42318] cursor-pointer"
                                  aria-label={`Remove ${word}`}
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {/* ================= TAB 4: QUEST LIBRARY & CONTENT ================= */}
        {tab === 'library' && (
          <div className="space-y-6">
            <div className="flex flex-wrap gap-1.5">
              {(['All', ...ALL_QUEST_CATEGORIES] as Array<'All' | QuestCategory>).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCatFilter(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-display font-bold border-2 cursor-pointer ${
                    catFilter === cat
                      ? 'bg-[#7655B5] text-white border-[#282339]'
                      : 'bg-white text-[#282339] border-[#282339]/30 hover:border-[#282339]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredQuests.map((q) => {
                const disabled = room.disabledQuestIds.includes(q.id);
                return (
                  <div
                    key={q.id}
                    className={`sq-card p-5 flex flex-col justify-between gap-4 ${disabled ? 'opacity-60' : ''}`}
                    style={{ backgroundColor: q.visualIdentity.pastelBg }}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs font-bold text-[#282339]/70">
                        <span className="font-mono">{q.id}</span>
                        <span>{q.estimatedDurationMin} min</span>
                      </div>
                      <h3 className="font-display font-extrabold text-2xl">{q.name}</h3>
                      <p className="text-xs text-[#282339]/80 leading-relaxed">{q.description}</p>
                      <p className="text-[11px] font-bold text-[#7655B5]">
                        {q.categories.join(' · ')}
                      </p>
                      <p className="text-[11px] text-[#282339]/70">
                        {q.minParticipants}–{q.maxParticipants} players · {q.teamSizeRequirement}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewQuestId(previewQuestId === q.id ? null : q.id)}
                        className="sq-btn bg-white px-3 py-1.5 text-xs"
                      >
                        Instructions
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const nextDisabled = disabled
                            ? room.disabledQuestIds.filter((id) => id !== q.id)
                            : [...room.disabledQuestIds, q.id];
                          setRoom(persistAndBroadcastRoom({ ...room, disabledQuestIds: nextDisabled }));
                        }}
                        className="sq-btn bg-white px-3 py-1.5 text-xs"
                      >
                        {disabled ? 'Enable' : 'Disable'}
                      </button>
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => {
                          setRoom(addQuestToLineup(room, q.id));
                          showToast(`Added "${q.name}" to lineup.`);
                        }}
                        className="sq-btn bg-[#7655B5] text-white px-3 py-1.5 text-xs"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add
                      </button>
                    </div>
                    {previewQuestId === q.id && (
                      <div className="p-3 rounded-xl border-2 border-[#282339] bg-white text-xs space-y-2">
                        <ul className="list-disc pl-4 space-y-1">
                          {q.instructions.map((ins) => <li key={ins}>{ins}</li>)}
                        </ul>
                        <div className="pt-1 border-t border-[#282339]/15 font-bold text-[#7655B5]">
                          Skill Unlocked: “{q.skillsUnlocked}”
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Custom Content Manager */}
            <div className="grid md:grid-cols-2 gap-5">
              <div className="sq-card p-5 space-y-3">
                <h3 className="font-display font-extrabold text-lg">Add Custom Find Your Fit Challenge</h3>
                <input
                  type="text"
                  value={customFitCat}
                  onChange={(e) => setCustomFitCat(e.target.value)}
                  placeholder="Category (e.g. Campus Life)"
                  className="sq-input text-sm"
                />
                <textarea
                  rows={2}
                  value={customFitPrompt}
                  onChange={(e) => setCustomFitPrompt(e.target.value)}
                  placeholder="Enter your custom question prompt…"
                  className="sq-input text-sm"
                />
                <input
                  type="text"
                  value={customFitAnswer}
                  onChange={(e) => setCustomFitAnswer(e.target.value)}
                  placeholder="Expected correct answer"
                  className="sq-input text-sm"
                />
                <button
                  type="button"
                  onClick={handleAddCustomFitChallenge}
                  className="sq-btn bg-[#D9ED9D] px-4 py-2 text-sm"
                >
                  <Plus className="w-4 h-4" /> Save Custom Challenge
                </button>
              </div>

              <div className="sq-card p-5 space-y-3">
                <h3 className="font-display font-extrabold text-lg">Escape Room Pack Validation</h3>
                <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
                  {getAllLastBellPacks(room.customContent['the-last-bell']).map((pk) => {
                    const errs = validateEscapeRoomPack(pk);
                    return (
                      <div key={pk.id} className="p-3 rounded-xl border-2 border-[#282339] flex items-center justify-between gap-2 text-xs">
                        <div>
                          <div className="font-display font-bold text-sm">
                            {pk.title} {pk.isCustom ? '(Custom)' : ''}
                          </div>
                          <div className="text-[#282339]/70 capitalize">
                            {pk.difficulty} · {pk.lock1.clues.length} clues · 4 puzzles · {pk.lock3.evidence.length} evidence cards
                          </div>
                        </div>
                        <span className={`font-bold px-2 py-1 rounded border border-[#282339] ${errs.length === 0 ? 'bg-[#D9ED9D]' : 'bg-[#F8DCD6]'}`}>
                          {errs.length === 0 ? 'Valid' : `${errs.length} issues`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="sq-card p-5 space-y-3 md:col-span-2 bg-[#D9ED9D]/25">
                <div>
                  <h3 className="font-display font-extrabold text-lg">Escape Room Pack Editor (The Last Bell)</h3>
                  <p className="text-xs text-[#282339]/70">
                    Create custom storylines, clues, Lock 2 puzzles, reward digits, evidence cards, and hints. Every pack is validated before saving.
                  </p>
                </div>
                <div className="grid sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={lbTitle}
                    onChange={(e) => setLbTitle(e.target.value)}
                    placeholder="Pack title (e.g. Midnight Auditorium)"
                    className="sq-input text-sm sm:col-span-2"
                  />
                  <select
                    value={lbDiff}
                    onChange={(e) => setLbDiff(e.target.value as LastBellDifficulty)}
                    className="sq-input text-sm"
                  >
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                </div>
                <textarea
                  rows={2}
                  value={lbStory}
                  onChange={(e) => setLbStory(e.target.value)}
                  placeholder="Storyline shown to teams…"
                  className="sq-input text-xs"
                />
                <div className="grid lg:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-xl border-2 border-[#282339] bg-white space-y-2">
                    <div className="font-display font-extrabold text-sm">Lock 1 · Clues & Code</div>
                    <input
                      type="text"
                      maxLength={4}
                      value={lbL1Code}
                      onChange={(e) => setLbL1Code(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="4-digit code"
                      className="sq-input font-mono text-xs py-1.5"
                    />
                    <textarea
                      rows={4}
                      value={lbL1Clues}
                      onChange={(e) => setLbL1Clues(e.target.value)}
                      placeholder="One private clue per line (min 3)"
                      className="sq-input text-xs"
                    />
                    <input
                      type="text"
                      value={lbL1Hint}
                      onChange={(e) => setLbL1Hint(e.target.value)}
                      placeholder="Lock 1 hint"
                      className="sq-input text-xs py-1.5"
                    />
                  </div>
                  <div className="p-3 rounded-xl border-2 border-[#282339] bg-white space-y-2">
                    <div className="font-display font-extrabold text-sm">
                      Lock 2 · 4 Puzzles (Code: <span className="font-mono text-[#7655B5]">{lbL2Digits.join('')}</span>)
                    </div>
                    {([0, 1, 2, 3] as const).map((i) => (
                      <div key={i} className="grid grid-cols-12 gap-1">
                        <input
                          type="text"
                          value={lbL2Prompts[i]}
                          onChange={(e) => setLbL2Prompts((p) => { const n = [...p] as [string,string,string,string]; n[i] = e.target.value; return n; })}
                          placeholder={`P${i + 1} prompt`}
                          className="col-span-6 border border-[#282339]/40 rounded px-1.5 py-1 text-[11px]"
                        />
                        <input
                          type="text"
                          value={lbL2Answers[i]}
                          onChange={(e) => setLbL2Answers((p) => { const n = [...p] as [string,string,string,string]; n[i] = e.target.value; return n; })}
                          placeholder="Ans"
                          className="col-span-4 border border-[#282339]/40 rounded px-1.5 py-1 text-[11px]"
                        />
                        <input
                          type="text"
                          maxLength={1}
                          value={lbL2Digits[i]}
                          onChange={(e) => setLbL2Digits((p) => { const n = [...p] as [string,string,string,string]; n[i] = e.target.value.replace(/\D/g, '').slice(0, 1); return n; })}
                          placeholder="#"
                          className="col-span-2 border border-[#282339]/40 rounded px-1.5 py-1 text-[11px] font-mono text-center"
                        />
                      </div>
                    ))}
                    <input
                      type="text"
                      value={lbL2Hint}
                      onChange={(e) => setLbL2Hint(e.target.value)}
                      placeholder="Lock 2 hint"
                      className="sq-input text-xs py-1.5"
                    />
                  </div>
                  <div className="p-3 rounded-xl border-2 border-[#282339] bg-white space-y-2">
                    <div className="font-display font-extrabold text-sm">Lock 3 · Doors & Evidence</div>
                    <select
                      value={lbL3Door}
                      onChange={(e) => setLbL3Door(e.target.value as LastBellDoorId)}
                      className="sq-input text-xs py-1.5"
                    >
                      <option value="A">Correct Exit: Door A</option>
                      <option value="B">Correct Exit: Door B</option>
                      <option value="C">Correct Exit: Door C</option>
                    </select>
                    <textarea
                      rows={3}
                      value={lbL3Evidence}
                      onChange={(e) => setLbL3Evidence(e.target.value)}
                      placeholder="type|time|source|text (one per line)"
                      className="sq-input text-[11px] font-mono"
                    />
                    <input
                      type="text"
                      value={lbL3Explain}
                      onChange={(e) => setLbL3Explain(e.target.value)}
                      placeholder="Why this door is correct"
                      className="sq-input text-xs py-1.5"
                    />
                    <input
                      type="text"
                      value={lbL3Hint}
                      onChange={(e) => setLbL3Hint(e.target.value)}
                      placeholder="Lock 3 hint"
                      className="sq-input text-xs py-1.5"
                    />
                  </div>
                </div>
                {lbErrors.length > 0 && (
                  <div className="p-2.5 rounded-lg border-2 border-[#282339] bg-[#F8DCD6] text-xs font-bold space-y-0.5">
                    {lbErrors.map((err) => <div key={err}>• {err}</div>)}
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleSaveCustomLastBellPack}
                  className="sq-btn bg-[#D9ED9D] px-4 py-2 text-sm"
                >
                  <Plus className="w-4 h-4" /> Validate & Save Puzzle Pack
                </button>
              </div>

              <div className="sq-card p-5 space-y-3 md:col-span-2 bg-[#E6DBFA]/25">
                <div>
                  <h3 className="font-display font-extrabold text-lg">Upload Custom Picture Perfect Set (4 Images)</h3>
                  <p className="text-xs text-[#282339]/70">
                    Upload 4 look-alike images from your device (auto-compressed to 480×480 JPEG) or paste direct image URLs. Answers are tracked by stable image ID, never option letter.
                  </p>
                </div>
                <div className="grid sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={ppTitle}
                    onChange={(e) => setPpTitle(e.target.value)}
                    placeholder="Set title (e.g. Campus Mascot)"
                    className="sq-input text-sm"
                  />
                  <input
                    type="text"
                    value={ppTheme}
                    onChange={(e) => setPpTheme(e.target.value)}
                    placeholder="Theme (e.g. Custom Event)"
                    className="sq-input text-sm"
                  />
                  <select
                    value={ppDiff}
                    onChange={(e) => setPpDiff(e.target.value as PicturePerfectDifficulty)}
                    className="sq-input text-sm"
                  >
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                </div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {([0, 1, 2, 3] as const).map((idx) => (
                    <div key={idx} className="p-2.5 rounded-xl border-2 border-[#282339] bg-white space-y-2 text-xs">
                      <div className="flex items-center justify-between font-bold text-[#7655B5]">
                        <span>Image {idx + 1}</span>
                        {ppUrls[idx] && <Check className="w-3.5 h-3.5 text-[#282339]" />}
                      </div>
                      {ppUrls[idx] ? (
                        <img
                          src={ppUrls[idx]}
                          alt={`Custom preview ${idx + 1}`}
                          className="w-full aspect-square object-cover rounded-lg border border-[#282339]/25"
                        />
                      ) : (
                        <div className="w-full aspect-square rounded-lg border-2 border-dashed border-[#282339]/25 flex items-center justify-center text-[11px] text-[#282339]/50">
                          No image
                        </div>
                      )}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => handlePicturePerfectFileUpload(idx, e.target.files?.[0] ?? null)}
                        className="w-full text-[11px]"
                      />
                      <input
                        type="url"
                        value={ppUrls[idx].startsWith('data:') ? '' : ppUrls[idx]}
                        onChange={(e) =>
                          setPpUrls((prev) => {
                            const next = [...prev] as [string, string, string, string];
                            next[idx] = e.target.value;
                            return next;
                          })
                        }
                        placeholder="…or paste image URL"
                        className="w-full border border-[#282339]/40 rounded px-2 py-1 text-[11px]"
                      />
                      <input
                        type="text"
                        value={ppLabels[idx]}
                        onChange={(e) =>
                          setPpLabels((prev) => {
                            const next = [...prev] as [string, string, string, string];
                            next[idx] = e.target.value;
                            return next;
                          })
                        }
                        placeholder="Host note (hidden from guessers)"
                        className="w-full border border-[#282339]/40 rounded px-2 py-1 text-[11px]"
                      />
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleAddCustomPicturePerfectSet}
                  className="sq-btn bg-[#E6DBFA] px-4 py-2 text-sm"
                >
                  <Plus className="w-4 h-4" /> Save Custom Image Set
                </button>
              </div>
            </div>

            {/* Question & Prompt Bank Browser (All 5 Quests) */}
            <div className="sq-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display font-extrabold text-xl">Question & Content Bank</h3>
                  <p className="text-xs text-[#282339]/70">
                    Inspect the full built-in question, prompt, product, twist, and scenario sets for every quest.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {allQuests.map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setBankQuestId(q.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-display font-bold border-2 cursor-pointer ${
                        bankQuestId === q.id
                          ? 'bg-[#7655B5] text-white border-[#282339]'
                          : 'bg-white text-[#282339] border-[#282339]/30 hover:border-[#282339]'
                      }`}
                    >
                      {q.name}
                    </button>
                  ))}
                </div>
              </div>

              {bankQuestId === 'find-your-fit' && (() => {
                const customList = Array.isArray((room.customContent['find-your-fit'] as { challenges?: FitChallenge[] })?.challenges)
                  ? ((room.customContent['find-your-fit'] as { challenges: FitChallenge[] }).challenges)
                  : [];
                const combined = [...DEFAULT_FIT_CHALLENGES, ...customList];
                const cats = Array.from(new Set([...FIT_CATEGORIES, ...customList.map((c) => c.category)]));
                const shown = bankFitCat === 'All' ? combined : combined.filter((c) => c.category === bankFitCat);
                return (
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-1.5">
                      {['All', ...cats].map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setBankFitCat(c)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-bold border cursor-pointer ${
                            bankFitCat === c ? 'bg-[#F8DCD6] border-[#282339]' : 'bg-white border-[#282339]/25'
                          }`}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                    <p className="text-xs font-mono text-[#282339]/65">{shown.length} challenges shown</p>
                    <div className="grid md:grid-cols-2 gap-2.5 max-h-[420px] overflow-y-auto pr-1">
                      {shown.map((ch) => (
                        <div key={ch.id} className="p-3 rounded-xl border-2 border-[#282339]/20 bg-white space-y-1 text-xs">
                          <div className="flex items-center justify-between gap-2 font-bold text-[#7655B5]">
                            <span>{ch.category}</span>
                            <span className="uppercase font-mono text-[10px]">{ch.type}</span>
                          </div>
                          <p className="font-medium text-[#282339]">{ch.prompt}</p>
                          {ch.options && (
                            <p className="text-[#282339]/65">Options: {ch.options.join(' · ')}</p>
                          )}
                          <p className="font-mono text-[11px] text-[#282339]/80">Answer: {ch.correctAnswer}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {bankQuestId === 'colour-chaos' && (
                <div className="space-y-3">
                  <div className="p-3 rounded-xl border-2 border-[#282339] bg-[#DCEAF9]/45 text-xs space-y-1">
                    <div className="font-display font-extrabold text-sm">
                      Captain + Builders 4×4 Grid Mode
                    </div>
                    <p className="text-[#282339]/80">
                      Each round picks <strong>1 Captain per team</strong> (only they see the team’s unique 4×4 target pattern) and gives the other{' '}
                      <strong>x − 1 players</strong> one colour each. Fastest finisher scores highest XP, the slowest finisher gets <strong>0 XP</strong>, and incomplete teams get <strong>0 XP</strong>.
                    </p>
                  </div>
                  <p className="text-xs font-mono text-[#282339]/65">{DEFAULT_CHAOS_TASKS.length} archived reference prompts</p>
                  <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[340px] overflow-y-auto pr-1">
                    {DEFAULT_CHAOS_TASKS.map((t, i) => (
                      <div key={t.id} className="p-3 rounded-xl border-2 border-[#282339]/20 bg-[#DCEAF9]/25 space-y-1 text-xs">
                        <div className="flex items-center justify-between font-bold text-[#7655B5]">
                          <span>#{i + 1} {t.title}</span>
                          <span className="uppercase font-mono text-[10px]">{t.type}</span>
                        </div>
                        <p className="text-[#282339]/80">{t.instruction}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {bankQuestId === 'bad-ideas-inc' && (
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#282339]/65">
                      Absurd Products ({DEFAULT_BAD_IDEAS.length})
                    </p>
                    <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                      {DEFAULT_BAD_IDEAS.map((prod) => (
                        <div key={prod.id} className="p-3 rounded-xl border-2 border-[#282339]/20 bg-[#FAF0B8]/40 text-xs">
                          <div className="font-display font-bold text-sm">{prod.name}</div>
                          <p className="text-[#282339]/75">{prod.tagline}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#282339]/65">
                      Plot Twists — Host & Team Only ({DEFAULT_PITCH_TWISTS.length})
                    </p>
                    <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                      {DEFAULT_PITCH_TWISTS.map((tw) => (
                        <div key={tw.id} className="p-3 rounded-xl border-2 border-[#282339]/20 bg-[#F8DCD6]/45 text-xs font-medium">
                          {tw.text}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {bankQuestId === 'picture-perfect' && (() => {
                const sets = getAllPicturePerfectSets(room.customContent['picture-perfect']);
                return (
                  <div className="space-y-3">
                    <p className="text-xs font-mono text-[#282339]/65">
                      {sets.length} visual challenge sets ({sets.length * 4} distinct images)
                    </p>
                    <div className="grid md:grid-cols-2 gap-3 max-h-[480px] overflow-y-auto pr-1">
                      {sets.map((set, i) => (
                        <div key={set.id} className="p-3 rounded-xl border-2 border-[#282339]/25 bg-[#E6DBFA]/30 space-y-2 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="font-display font-extrabold text-sm text-[#282339]">
                                #{i + 1} {set.title}
                              </div>
                              <div className="text-[11px] text-[#282339]/70">{set.theme}</div>
                            </div>
                            <span className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded border border-[#282339]/40 bg-white">
                              {set.isCustom ? 'custom' : set.difficulty}
                            </span>
                          </div>
                          <div className="grid grid-cols-4 gap-1.5">
                            {set.options.map((opt, oi) => (
                              <div key={opt.id} className="space-y-1">
                                <img
                                  src={opt.imageUrl}
                                  alt={opt.label}
                                  loading="lazy"
                                  className="w-full aspect-square object-cover rounded-lg border border-[#282339]/30 bg-white"
                                />
                                <div className="text-[10px] leading-tight text-[#282339]/75 line-clamp-2" title={opt.label}>
                                  <span className="font-mono font-bold text-[#7655B5]">{String.fromCharCode(65 + oi)}:</span> {opt.label}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {bankQuestId === 'the-last-bell' && (
                <div className="space-y-4 max-h-[460px] overflow-y-auto pr-1">
                  {getAllLastBellPacks(room.customContent['the-last-bell']).map((pk) => (
                    <div key={pk.id} className="p-4 rounded-xl border-2 border-[#282339]/25 bg-[#D9ED9D]/25 space-y-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="font-display font-extrabold text-base">{pk.title}</h4>
                          <p className="text-[#282339]/75">{pk.storyline}</p>
                        </div>
                        <span className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded border border-[#282339]/40 bg-white">
                          {pk.isCustom ? 'custom' : pk.difficulty}
                        </span>
                      </div>
                      <div className="grid md:grid-cols-3 gap-2.5">
                        <div className="p-2.5 rounded-lg bg-white border border-[#282339]/20 space-y-1">
                          <div className="font-bold text-[#7655B5]">Lock 1 · Code {pk.lock1.code}</div>
                          <p className="text-[11px]">{pk.lock1.clues.length} private clues</p>
                          <p className="text-[11px] text-[#282339]/70">Hint: {pk.lock1.hint}</p>
                        </div>
                        <div className="p-2.5 rounded-lg bg-white border border-[#282339]/20 space-y-1">
                          <div className="font-bold text-[#7655B5]">Lock 2 · Code {pk.lock2.code}</div>
                          <ul className="space-y-0.5 text-[11px]">
                            {pk.lock2.challenges.map((ch) => (
                              <li key={ch.id}>• {ch.title} ({ch.answer} → <strong>{ch.rewardDigit}</strong>)</li>
                            ))}
                          </ul>
                        </div>
                        <div className="p-2.5 rounded-lg bg-white border border-[#282339]/20 space-y-1">
                          <div className="font-bold text-[#7655B5]">Lock 3 · Door {pk.lock3.correctDoor}</div>
                          <p className="text-[11px]">{pk.lock3.evidence.length} evidence cards</p>
                          <p className="text-[11px] text-[#282339]/70">{pk.lock3.explanation}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= TAB 5: XP LEDGER ================= */}
        {tab === 'ledger' && (
          <div className="grid lg:grid-cols-3 gap-6">
            <div className="space-y-4">
              <div className="sq-card p-5 space-y-3">
                <h3 className="font-display font-extrabold text-lg">Manual XP Adjustment</h3>
                <select
                  value={adjTeamId || room.teams[0]?.id || ''}
                  onChange={(e) => setAdjTeamId(e.target.value)}
                  className="sq-input text-sm"
                >
                  {room.teams.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
                <input
                  type="number"
                  value={adjAmount}
                  onChange={(e) => setAdjAmount(e.target.value)}
                  className="sq-input font-mono text-sm"
                  placeholder="XP amount (use - for penalty)"
                />
                <input
                  type="text"
                  value={adjReason}
                  onChange={(e) => setAdjReason(e.target.value)}
                  className="sq-input text-sm"
                  placeholder="Reason (e.g. Crowd energy bonus)"
                />
                <button
                  type="button"
                  onClick={() => {
                    const tid = adjTeamId || room.teams[0]?.id;
                    const amt = Number(adjAmount);
                    if (!tid || Number.isNaN(amt) || amt === 0) return;
                    setRoom(addManualXpAdjustment(room, tid, amt, adjReason));
                    setAdjReason('');
                    showToast('Recorded XP adjustment.');
                  }}
                  className="sq-btn w-full bg-[#7655B5] text-white py-2 text-sm"
                >
                  <Award className="w-4 h-4" /> Record Transaction
                </button>
              </div>

              <div className="sq-card p-5 space-y-3">
                <h3 className="font-display font-extrabold text-lg">Standardised Rank XP</h3>
                <div className="grid grid-cols-2 gap-2 text-xs font-bold">
                  <label className="space-y-1">
                    <span>1st Place XP</span>
                    <input
                      type="number"
                      value={room.scoringSettings.maxRankXp}
                      onChange={(e) =>
                        setRoom(updateScoringSettings(room, { ...room.scoringSettings, maxRankXp: Number(e.target.value) }))
                      }
                      className="sq-input font-mono py-1.5"
                    />
                  </label>
                  <label className="space-y-1">
                    <span>Last Place XP</span>
                    <input
                      type="number"
                      value={room.scoringSettings.minRankXp}
                      onChange={(e) =>
                        setRoom(updateScoringSettings(room, { ...room.scoringSettings, minRankXp: Number(e.target.value) }))
                      }
                      className="sq-input font-mono py-1.5"
                    />
                  </label>
                </div>
                <p className="text-xs font-mono text-[#282339]/75">
                  Scale ({room.teams.length} teams): {getRankXpTable(room.teams.length, room.scoringSettings).join(' / ')} XP
                </p>
              </div>
            </div>

            <div className="lg:col-span-2 sq-card p-5 space-y-3">
              <h3 className="font-display font-extrabold text-xl">
                Auditable Score Transaction Ledger ({room.transactions.length})
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead>
                    <tr className="border-b-2 border-[#282339] text-xs uppercase text-[#282339]/70">
                      <th className="py-2 pr-3">Team</th>
                      <th className="py-2 pr-3">Reason</th>
                      <th className="py-2 pr-3 text-right">XP</th>
                      <th className="py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#282339]/10">
                    {room.transactions.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-[#282339]/60">
                          No score transactions recorded yet.
                        </td>
                      </tr>
                    ) : (
                      [...room.transactions].reverse().map((tx) => {
                        const team = room.teams.find((t) => t.id === tx.teamId);
                        return (
                          <tr key={tx.id} className={tx.reversed ? 'opacity-45 line-through' : ''}>
                            <td className="py-2.5 pr-3 font-bold whitespace-nowrap">{team?.name ?? tx.teamId}</td>
                            <td className="py-2.5 pr-3 text-xs">{tx.reason}</td>
                            <td className="py-2.5 pr-3 font-mono font-bold text-right tabular-nums whitespace-nowrap">
                              {tx.amount >= 0 ? `+${tx.amount}` : tx.amount}
                            </td>
                            <td className="py-2.5 text-right">
                              {!tx.reversed && tx.type !== 'reversal' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRoom(reverseXpTransaction(room, tx.id));
                                    showToast('Transaction reversed.');
                                  }}
                                  className="sq-btn bg-white px-2 py-1 text-[11px]"
                                >
                                  <RotateCcw className="w-3 h-3" /> Undo
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
