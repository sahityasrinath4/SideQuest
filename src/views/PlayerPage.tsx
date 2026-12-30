import React, { useEffect, useState } from 'react';
import { ArrowRight, Trophy, Wifi, WifiOff } from 'lucide-react';
import { SidequestLogo } from '../components/SidequestLogo';
import { CountdownTimer } from '../components/SharedUI';
import { getQuestModule } from '../engine/registry';
import { computeLeaderboard } from '../engine/scoring';
import type { Player, RoomState } from '../engine/types';
import {
  joinPlayer,
  loadPlayerSession,
  loadRoom,
  persistAndBroadcastRoom,
  savePlayerSession,
  setActiveQuestPhase,
  subscribeToRoom,
  updateActiveQuestState,
} from '../services/gameStore';

interface PlayerPageProps {
  initialRoomCode?: string;
  navigate: (hash: string) => void;
}

export const PlayerPage: React.FC<PlayerPageProps> = ({ initialRoomCode = '', navigate }) => {
  const [codeInput, setCodeInput] = useState(initialRoomCode.toUpperCase());
  const [nameInput, setNameInput] = useState('');
  const [activeCode, setActiveCode] = useState(initialRoomCode.toUpperCase());
  const [room, setRoom] = useState<RoomState | null>(() =>
    initialRoomCode ? loadRoom(initialRoomCode) : null
  );
  const [playerId, setPlayerId] = useState<string | null>(() => {
    const s = loadPlayerSession(initialRoomCode || undefined);
    return s?.playerId ?? null;
  });
  const [error, setError] = useState<string | null>(null);
  const [online, setOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);

  useEffect(() => {
    const onUp = () => setOnline(true);
    const onDown = () => setOnline(false);
    window.addEventListener('online', onUp);
    window.addEventListener('offline', onDown);
    return () => {
      window.removeEventListener('online', onUp);
      window.removeEventListener('offline', onDown);
    };
  }, []);

  useEffect(() => {
    if (!activeCode) return;
    setRoom(loadRoom(activeCode));
    return subscribeToRoom(activeCode, (next) => setRoom(next));
  }, [activeCode]);

  const currentPlayer: Player | null = room && playerId
    ? room.players.find((p) => p.id === playerId) ?? null
    : null;

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const code = codeInput.trim().toUpperCase();
    const name = nameInput.trim();
    if (!code || !name) {
      setError('Enter both a room code and your display name.');
      return;
    }
    const found = loadRoom(code);
    if (!found) {
      setError(`Room "${code}" was not found. Ask your host to check the room code.`);
      return;
    }
    try {
      const { room: nextRoom, player } = joinPlayer(found, name, playerId ?? undefined);
      setActiveCode(code);
      setRoom(nextRoom);
      setPlayerId(player.id);
      savePlayerSession({ playerId: player.id, roomCode: code, name: player.name, mode: found.mode });
      navigate(`#/play/${code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to join room.');
    }
  };

  if (!room || !currentPlayer) {
    return (
      <div className="min-h-screen bg-white text-[#282339] flex flex-col">
        <header className="px-5 py-5 flex items-center justify-between">
          <button type="button" onClick={() => navigate('#/')} className="cursor-pointer">
            <SidequestLogo size="sm" />
          </button>
        </header>

        <main className="flex-1 flex items-center justify-center px-5 pb-12">
          <form onSubmit={handleJoin} className="w-full max-w-sm sq-card p-6 space-y-4">
            <div className="space-y-1">
              <h1 className="text-3xl font-display font-extrabold">Join Game</h1>
              <p className="text-sm text-[#282339]/75">No email or password needed. Jump right in!</p>
            </div>

            {error && (
              <div className="p-3 rounded-xl border-2 border-[#282339] bg-[#F8DCD6] text-xs font-bold">
                {error}
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="join-code" className="text-xs font-bold">Room Code</label>
              <input
                id="join-code"
                type="text"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                placeholder="ABC123"
                maxLength={8}
                className="sq-input font-mono font-bold uppercase tracking-widest text-lg"
                required
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="join-name" className="text-xs font-bold">Your Display Name</label>
              <input
                id="join-name"
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="e.g. Aarav"
                maxLength={24}
                className="sq-input text-base"
                required
              />
            </div>

            <button type="submit" className="sq-btn w-full bg-[#7655B5] text-white py-3.5 text-base">
              Enter SIDEQUEST
              <ArrowRight className="w-5 h-5" />
            </button>
          </form>
        </main>
      </div>
    );
  }

  const team = room.teams.find((t) => t.id === currentPlayer.teamId);
  const activeItem = room.lineup.find((i) => i.instanceId === room.activeQuestInstanceId) ?? null;
  const activeMod = activeItem ? getQuestModule(activeItem.questId) : null;
  const board = computeLeaderboard(room.teams, room.transactions);
  const myTeamRank = board.find((b) => b.team.id === team?.id);

  return (
    <div className="min-h-screen bg-white text-[#282339] flex flex-col">
      {/* Compact Mobile Header (well under 15% viewport height) */}
      <header className="px-4 py-3 border-b-2 border-[#282339] bg-white flex items-center justify-between gap-2 sticky top-0 z-20">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-8 h-8 rounded-lg border-2 border-[#282339] flex items-center justify-center font-bold text-sm shrink-0"
            style={{ backgroundColor: team?.color ?? '#E6DBFA' }}
          >
            {team?.symbol ?? '?'}
          </span>
          <div className="min-w-0">
            <div className="font-display font-bold text-sm leading-tight truncate">{currentPlayer.name}</div>
            <div className="text-[11px] font-bold text-[#7655B5] truncate">{team?.name ?? 'Assigning…'}</div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {room.stage === 'quest_active' && room.activeQuestState && (
            <CountdownTimer
              endsAt={room.activeQuestState.timer.endsAt}
              paused={room.activeQuestState.timer.paused}
              pausedRemainingMs={room.activeQuestState.timer.pausedRemainingMs}
              size="sm"
            />
          )}
          <span className="text-[#282339]/60" title={online ? 'Connected' : 'Offline'}>
            {online ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4 text-red-600" />}
          </span>
        </div>
      </header>

      <main className="flex-1 w-full max-w-md mx-auto px-4 py-5 space-y-4">
        {room.stage === 'lobby' && (
          <div className="space-y-4 text-center pt-4">
            <div className="sq-card p-6 space-y-2" style={{ backgroundColor: team?.color ?? '#D9ED9D' }}>
              <p className="text-xs font-bold uppercase tracking-wider text-[#282339]/70">You’re In!</p>
              <h2 className="text-3xl font-display font-extrabold">{team?.name ?? 'Waiting for team'}</h2>
              <p className="text-sm font-medium text-[#282339]/80">
                Look up at the big screen — the host will launch the first quest shortly!
              </p>
            </div>

            {room.revealUpcomingQuests && (
              <div className="sq-card-flat p-4 text-left space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[#7655B5]">Tonight’s Lineup</p>
                {room.lineup
                  .filter((i) => i.status !== 'skipped')
                  .map((i, idx) => (
                    <div key={i.instanceId} className="text-sm font-display font-bold">
                      {idx + 1}. {getQuestModule(i.questId)?.name}
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}

        {room.stage === 'quest_intro' && activeMod && (
          <div className="sq-card p-6 text-center space-y-3" style={{ backgroundColor: activeMod.visualIdentity.pastelBg }}>
            <p className="text-xs font-bold uppercase tracking-wider text-[#282339]/70">Get Ready!</p>
            <h2 className="text-3xl font-display font-extrabold">{activeMod.name}</h2>
            <p className="text-sm font-bold text-[#7655B5]">{activeMod.shortTagline}</p>
            <p className="text-xs text-[#282339]/80">Read the instructions on the big screen!</p>
          </div>
        )}

        {room.stage === 'quest_active' && activeMod && activeItem && room.activeQuestState && (
          <activeMod.PlayerView
            room={room}
            lineupItem={activeItem}
            questState={room.activeQuestState}
            currentPlayer={currentPlayer}
            updateQuestData={(updater) => {
              setRoom((prev) => {
                if (!prev || !prev.activeQuestState) return prev;
                const nextData = updater(prev.activeQuestState.data);
                return persistAndBroadcastRoom({
                  ...prev,
                  activeQuestState: { ...prev.activeQuestState, data: nextData },
                });
              });
            }}
            setQuestPhase={(phase, sec) =>
              setRoom((prev) => (prev ? setActiveQuestPhase(prev, phase, sec) : prev))
            }
            updateQuestState={(options) =>
              setRoom((prev) => (prev ? updateActiveQuestState(prev, options) : prev))
            }
            pauseOrResumeTimer={() => {}}
            completeQuest={() => {}}
          />
        )}

        {(room.stage === 'quest_results' || room.stage === 'leaderboard' || room.stage === 'finale') && (
          <div className="sq-card p-6 text-center space-y-3 bg-[#D9ED9D]">
            <Trophy className="w-12 h-12 mx-auto text-[#282339]" />
            <h2 className="text-3xl font-display font-extrabold">
              {room.stage === 'finale' ? 'Check the Big Screen!' : 'Eyes on the Leaderboard!'}
            </h2>
            {myTeamRank && (
              <p className="font-mono font-extrabold text-2xl text-[#7655B5] tabular-nums">
                Rank #{myTeamRank.rank} · {myTeamRank.totalXp} XP
              </p>
            )}
            <p className="text-xs font-medium text-[#282339]/80">
              Your team stays locked in between quests — no need to rejoin.
            </p>
          </div>
        )}
      </main>
    </div>
  );
};
