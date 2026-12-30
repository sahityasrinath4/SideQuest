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
} from 'lucide-react';
import { SidequestLogo } from '../components/SidequestLogo';
import { CountdownTimer, QrCodeDisplay, SoundToggle } from '../components/SharedUI';
import { getAllQuests, getQuestModule, getQuestsByCategory } from '../engine/registry';
import { computeLeaderboard, exportResultsToCsv, getRankXpTable } from '../engine/scoring';
import { sound } from '../engine/sound';
import {
  ALL_QUEST_CATEGORIES,
  type EventTemplate,
  type QuestCategory,
  type RoomState,
} from '../engine/types';
import { DEFAULT_SCENARIOS, validateScenario } from '../data/plotTwistContent';
import type { FitChallenge } from '../data/fitContent';
import {
  addManualXpAdjustment,
  addQuestToLineup,
  addTeam,
  completeActiveQuest,
  deleteEventTemplate,
  getNextScheduledQuest,
  launchActiveQuest,
  loadEventTemplates,
  loadRoom,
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
  setRoomStage,
  simulatePilotParticipants,
  skipQuestInLineup,
  subscribeToRoom,
  toggleQuestPause,
  updateLineupItem,
  updateScoringSettings,
  updateTeam,
} from '../services/gameStore';

interface HostConsolePageProps {
  roomCode: string;
  navigate: (hash: string) => void;
}

type HostTab = 'control' | 'lobby' | 'lineup' | 'library' | 'ledger';

const TEAM_COLORS = ['#F8DCD6', '#DCEAF9', '#FAF0B8', '#E6DBFA', '#D9ED9D', '#EAAE71'];

export const HostConsolePage: React.FC<HostConsolePageProps> = ({ roomCode, navigate }) => {
  const [room, setRoom] = useState<RoomState | null>(() => loadRoom(roomCode));
  const [tab, setTab] = useState<HostTab>('control');
  const [templates, setTemplates] = useState<EventTemplate[]>(() => loadEventTemplates());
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
  const [previewQuestId, setPreviewQuestId] = useState<string | null>(null);

  useEffect(() => {
    setRoom(loadRoom(roomCode));
    return subscribeToRoom(roomCode, (next) => setRoom(next));
  }, [roomCode]);

  const showToast = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 2600);
  };

  const allQuests = useMemo(() => getAllQuests(), []);
  const filteredQuests = useMemo(() => getQuestsByCategory(catFilter), [catFilter]);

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
              <span className={`px-2 py-1 rounded-lg border-2 border-[#282339] ${room.mode === 'practice' ? 'bg-[#FAF0B8]' : 'bg-[#DCEAF9]'}`}>
                {room.mode === 'practice' ? 'Practice Mode' : 'Live Mode'}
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
              Common Display
            </a>
            <a
              href={`#/play/${room.code}`}
              target="_blank"
              rel="noopener noreferrer"
              className="sq-btn bg-[#E6DBFA] px-3 py-1.5 text-xs"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Player Tab
            </a>
            <button
              type="button"
              onClick={handleExportCsv}
              className="sq-btn bg-white px-3 py-1.5 text-xs"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center gap-2 overflow-x-auto pb-2.5">
          {([
            ['control', 'Live Control'],
            ['lobby', `Lobby & Teams (${room.players.length})`],
            ['lineup', `Event Lineup (${room.lineup.filter((i) => i.status !== 'skipped').length})`],
            ['library', 'Quest Library & Content'],
            ['ledger', 'XP Ledger'],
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
                      onClick={() => setRoom(toggleQuestPause(room))}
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

            {/* Quest Intro Controls */}
            {room.stage === 'quest_intro' && activeMod && activeItem && (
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
                  </div>
                  <div className="flex flex-col gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const firstTimer = Object.values(activeItem.config.timeLimits ?? {})[0] ?? 90;
                        setRoom(launchActiveQuest(room, Number(firstTimer)));
                        sound.success();
                      }}
                      className="sq-btn bg-[#7655B5] text-white px-6 py-3 text-base"
                    >
                      <Play className="w-5 h-5" /> Start Quest Live!
                    </button>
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
            )}

            {/* Active Modular Quest Host Interface */}
            {room.stage === 'quest_active' && activeMod && activeItem && room.activeQuestState && (
              <activeMod.HostView
                room={room}
                lineupItem={activeItem}
                questState={room.activeQuestState}
                updateQuestData={updateActiveQuestData}
                setQuestPhase={(phase, timerSec) => setRoom(setActiveQuestPhase(room, phase, timerSec))}
                pauseOrResumeTimer={() => setRoom(toggleQuestPause(room))}
                completeQuest={(results) => {
                  setRoom(completeActiveQuest(room, results));
                  sound.fanfare();
                }}
                isHost
              />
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
                {room.mode === 'practice' && (
                  <button
                    type="button"
                    onClick={() => {
                      setRoom(simulatePilotParticipants(room, 40));
                      showToast('Simulated 40 pilot participants across teams.');
                    }}
                    className="sq-btn w-full bg-[#FAF0B8] py-2.5 text-sm"
                  >
                    <Users className="w-4 h-4" />
                    Simulate 40 Players
                  </button>
                )}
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
                          {item.questId === 'the-plot-twist' && (
                            <label className="flex items-center gap-1.5">
                              Scenario:
                              <select
                                value={String(item.config.scenarioId ?? 'scn-college-fest')}
                                onChange={(e) =>
                                  setRoom(
                                    updateLineupItem(room, item.instanceId, {
                                      config: { ...item.config, scenarioId: e.target.value },
                                    })
                                  )
                                }
                                className="border-2 border-[#282339] rounded px-1.5 py-0.5 bg-white"
                              >
                                {DEFAULT_SCENARIOS.map((scn) => (
                                  <option key={scn.id} value={scn.id}>{scn.title}</option>
                                ))}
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
                <h3 className="font-display font-extrabold text-lg">Plot Twist Scenario Validation</h3>
                <div className="space-y-2">
                  {DEFAULT_SCENARIOS.map((scn) => {
                    const errs = validateScenario(scn);
                    return (
                      <div key={scn.id} className="p-3 rounded-xl border-2 border-[#282339] flex items-center justify-between gap-2 text-xs">
                        <div>
                          <div className="font-display font-bold text-sm">{scn.title}</div>
                          <div className="text-[#282339]/70">
                            {scn.choices.length} choices · {scn.events.length} events · Budget {scn.currencySymbol}{scn.initialBudget.toLocaleString()}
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
