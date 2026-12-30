import React, { useEffect, useState } from 'react';
import { Sparkles, Trophy, Users } from 'lucide-react';
import { SidequestLogo } from '../components/SidequestLogo';
import { ConfettiBurst, CountdownTimer, ProgressBar, QrCodeDisplay } from '../components/SharedUI';
import { getQuestModule } from '../engine/registry';
import { computeLeaderboard } from '../engine/scoring';
import type { RoomState } from '../engine/types';
import { fetchRoomFromSupabase, loadRoom, persistAndBroadcastRoom, subscribeToRoom } from '../services/gameStore';

interface CommonDisplayPageProps {
  roomCode: string;
}

export const CommonDisplayPage: React.FC<CommonDisplayPageProps> = ({ roomCode }) => {
  const [room, setRoom] = useState<RoomState | null>(() => loadRoom(roomCode));

  useEffect(() => {
    let active = true;
    const local = loadRoom(roomCode);
    setRoom(local);
    fetchRoomFromSupabase(roomCode).then((remote) => {
      if (active && remote) setRoom(remote);
    });
    const unsub = subscribeToRoom(roomCode, (next) => setRoom(next));
    return () => {
      active = false;
      unsub();
    };
  }, [roomCode]);

  if (!room) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center p-10 text-center space-y-5">
        <SidequestLogo size="lg" />
        <h1 className="text-4xl font-display font-extrabold">Waiting for room {roomCode}…</h1>
        <p className="text-lg text-[#282339]/70">Make sure the host has created this live room and check the room code.</p>
      </div>
    );
  }

  const leaderboard = computeLeaderboard(room.teams, room.transactions);
  const maxXp = Math.max(100, ...leaderboard.map((r) => r.totalXp));
  const activeItem = room.lineup.find((i) => i.instanceId === room.activeQuestInstanceId) ?? null;
  const activeMod = activeItem ? getQuestModule(activeItem.questId) : null;
  const latestCompleted = room.completedQuests[room.completedQuests.length - 1] ?? null;
  const joinUrl = `${window.location.origin}${window.location.pathname}#/play/${room.code}`;
  const celebrate = room.stage === 'quest_results' || (room.stage === 'finale' && room.finaleRevealStep >= 3);

  const thirdPlace = leaderboard.filter((r) => r.rank === 3);
  const secondPlace = leaderboard.filter((r) => r.rank === 2);
  const champions = leaderboard.filter((r) => r.rank === 1);

  return (
    <div className="min-h-screen bg-white text-[#282339] flex flex-col sq-dots-bg">
      <ConfettiBurst active={celebrate} />

      {/* Clean Projector Top Bar */}
      <header className="px-6 sm:px-10 py-4 bg-white border-b-2 border-[#282339] flex items-center justify-between gap-6">
        <SidequestLogo size="sm" />
        <div className="flex items-center gap-4">
          {room.stage === 'quest_active' && room.activeQuestState && (
            <CountdownTimer
              endsAt={room.activeQuestState.timer.endsAt}
              paused={room.activeQuestState.timer.paused}
              pausedRemainingMs={room.activeQuestState.timer.pausedRemainingMs}
              size="md"
            />
          )}
          <div className="flex items-center gap-2 font-mono font-bold text-lg px-3.5 py-1.5 rounded-xl border-2 border-[#282339] bg-[#D9ED9D]">
            <span>{room.code}</span>
          </div>
          <div className="hidden sm:flex items-center gap-1.5 font-mono font-bold text-lg">
            <Users className="w-5 h-5 text-[#7655B5]" />
            <span className="tabular-nums">{room.players.length}</span>
          </div>
        </div>
      </header>

      <main className="flex-1 flex flex-col justify-center px-6 sm:px-12 py-8 max-w-7xl w-full mx-auto">
        {/* LOBBY */}
        {room.stage === 'lobby' && (
          <div className="grid lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-5 text-center space-y-5 sq-card p-8 bg-white">
              <p className="text-sm font-bold uppercase tracking-widest text-[#7655B5]">
                Scan to Join on Your Phone
              </p>
              <div className="flex justify-center">
                <QrCodeDisplay value={joinUrl} size={230} />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-[#282339]/65">Room Code</p>
                <p className="font-mono font-extrabold text-6xl tracking-[0.14em] text-[#282339]">
                  {room.code}
                </p>
              </div>
              <p className="text-lg font-display font-bold text-[#7655B5]">
                {room.players.length} players connected
              </p>
            </div>

            <div className="lg:col-span-7 space-y-6">
              <div className="space-y-2">
                <h1 className="text-5xl sm:text-6xl font-display font-extrabold leading-tight">
                  {room.title}
                </h1>
                <p className="text-2xl font-display font-bold text-[#7655B5]">
                  Life isn’t on the syllabus.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                {room.teams.map((t) => {
                  const count = room.players.filter((p) => p.teamId === t.id).length;
                  return (
                    <div
                      key={t.id}
                      className="sq-card p-5 flex items-center justify-between gap-3"
                      style={{ backgroundColor: t.color }}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-11 h-11 rounded-xl border-2 border-[#282339] bg-white flex items-center justify-center font-bold text-xl shrink-0">
                          {t.symbol}
                        </span>
                        <span className="font-display font-extrabold text-2xl truncate">{t.name}</span>
                      </div>
                      <span className="font-mono font-extrabold text-2xl tabular-nums shrink-0">{count}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* QUEST INTRO (No Skill Unlocked spoiler!) */}
        {room.stage === 'quest_intro' && activeMod && (
          <div className="max-w-5xl mx-auto w-full space-y-8 text-center">
            <div
              className="sq-card p-10 sm:p-14 space-y-5"
              style={{ backgroundColor: activeMod.visualIdentity.pastelBg }}
            >
              <p className="font-mono font-bold text-lg uppercase tracking-widest text-[#282339]/70">
                {activeMod.visualIdentity.badgeLabel} · {activeMod.estimatedDurationMin} Minutes
              </p>
              <h1 className="text-5xl sm:text-7xl font-display font-extrabold leading-none">
                {activeMod.name}
              </h1>
              <p className="text-2xl sm:text-3xl font-display font-bold text-[#7655B5]">
                {activeMod.shortTagline}
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-4 text-left">
              {activeMod.instructions.map((ins, i) => (
                <div key={ins} className="sq-card-sm p-5 bg-white flex items-start gap-3">
                  <span className="font-mono font-extrabold text-lg w-8 h-8 rounded-lg border-2 border-[#282339] bg-[#D9ED9D] flex items-center justify-center shrink-0">
                    {i + 1}
                  </span>
                  <p className="font-display font-bold text-lg leading-snug">{ins}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* QUEST ACTIVE */}
        {room.stage === 'quest_active' && activeMod && activeItem && room.activeQuestState && (
          <activeMod.DisplayView
            room={room}
            lineupItem={activeItem}
            questState={room.activeQuestState}
            updateQuestData={(updater) => {
              if (!room.activeQuestState) return;
              const nextData = updater(room.activeQuestState.data);
              setRoom(
                persistAndBroadcastRoom({
                  ...room,
                  activeQuestState: { ...room.activeQuestState, data: nextData },
                })
              );
            }}
            setQuestPhase={() => {}}
            pauseOrResumeTimer={() => {}}
            completeQuest={() => {}}
            isDisplay
          />
        )}

        {/* QUEST RESULTS + SKILL UNLOCKED */}
        {room.stage === 'quest_results' && latestCompleted && (
          <div className="max-w-5xl mx-auto w-full space-y-8">
            <div className="text-center space-y-1">
              <p className="text-sm font-bold uppercase tracking-widest text-[#7655B5]">
                Quest Complete
              </p>
              <h1 className="text-4xl sm:text-6xl font-display font-extrabold">
                {getQuestModule(latestCompleted.questId)?.name ??
                  (latestCompleted.questId === 'lost-in-transmission'
                    ? 'Lost in Transmission'
                    : latestCompleted.questId === 'the-plot-twist'
                      ? 'The Plot Twist'
                      : latestCompleted.questId)}{' '}
                Results
              </h1>
            </div>

            <div className="grid gap-3">
              {latestCompleted.results.map((r) => {
                const team = room.teams.find((t) => t.id === r.teamId);
                return (
                  <div
                    key={r.teamId}
                    className={`sq-card p-5 flex flex-wrap items-center justify-between gap-4 sq-animate-pop ${
                      r.rank === 1 ? 'bg-[#D9ED9D]' : 'bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-4">
                      <span className="font-mono font-extrabold text-3xl w-12 text-center tabular-nums">
                        #{r.rank}
                      </span>
                      <span
                        className="w-11 h-11 rounded-xl border-2 border-[#282339] flex items-center justify-center font-bold text-xl"
                        style={{ backgroundColor: team?.color }}
                      >
                        {team?.symbol}
                      </span>
                      <div>
                        <div className="font-display font-extrabold text-2xl">{team?.name}</div>
                        <div className="text-sm font-bold text-[#282339]/75">{r.rawLabel}</div>
                      </div>
                    </div>
                    <div className="font-mono font-extrabold text-3xl text-[#7655B5] tabular-nums">
                      +{r.awardedXp} XP
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="sq-card p-7 bg-[#E6DBFA] text-center space-y-2">
              <div className="inline-flex items-center gap-2 font-display font-extrabold text-sm uppercase tracking-widest text-[#7655B5]">
                <Sparkles className="w-5 h-5" /> Skill Unlocked
              </div>
              <p className="text-2xl sm:text-3xl font-display font-extrabold leading-snug max-w-4xl mx-auto">
                “{latestCompleted.skillUnlocked}”
              </p>
              {latestCompleted.questId === 'picture-perfect' && (
                <p className="text-base font-medium text-[#282339]/80 pt-2 border-t-2 border-[#282339]/15 max-w-3xl mx-auto">
                  Host reflection: “What details did you assume were obvious, but your teammates interpreted differently?”
                </p>
              )}
              {latestCompleted.questId === 'the-last-bell' && (
                <div className="flex flex-wrap justify-center gap-2.5 pt-3 border-t-2 border-[#282339]/15">
                  {['Collaboration', 'Delegation', 'Critical Thinking'].map((skill) => (
                    <span
                      key={skill}
                      className="px-3.5 py-1.5 rounded-xl border-2 border-[#282339] bg-[#D9ED9D] font-display font-extrabold text-sm"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* LEADERBOARD */}
        {room.stage === 'leaderboard' && (
          <div className="max-w-5xl mx-auto w-full space-y-6">
            <div className="text-center">
              <p className="text-sm font-bold uppercase tracking-widest text-[#7655B5]">
                Overall Standings
              </p>
              <h1 className="text-5xl font-display font-extrabold">Live XP Leaderboard</h1>
            </div>
            <div className="grid gap-4">
              {leaderboard.map((row) => (
                <div key={row.team.id} className="sq-card p-5 space-y-2.5 bg-white">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-4 min-w-0">
                      <span className="font-mono font-extrabold text-3xl w-12 text-center tabular-nums">
                        #{row.rank}
                      </span>
                      <span
                        className="w-11 h-11 rounded-xl border-2 border-[#282339] flex items-center justify-center font-bold text-xl shrink-0"
                        style={{ backgroundColor: row.team.color }}
                      >
                        {row.team.symbol}
                      </span>
                      <span className="font-display font-extrabold text-3xl truncate">{row.team.name}</span>
                    </div>
                    <span className="font-mono font-extrabold text-3xl text-[#7655B5] tabular-nums shrink-0">
                      {row.totalXp} XP
                    </span>
                  </div>
                  <ProgressBar value={row.totalXp} max={maxXp} color={row.rank === 1 ? '#D9ED9D' : '#7655B5'} height="h-5" />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* GRAND FINALE */}
        {room.stage === 'finale' && (
          <div className="max-w-5xl mx-auto w-full text-center space-y-8">
            <div className="space-y-2">
              <Trophy className="w-16 h-16 mx-auto text-[#7655B5]" />
              <h1 className="text-5xl sm:text-7xl font-display font-extrabold">
                {room.finaleRevealStep >= 3 ? 'Quest Masters!' : 'Grand Finale Reveal'}
              </h1>
            </div>

            {room.finaleRevealStep >= 3 && champions.length > 0 && (
              <div className="sq-card p-10 bg-[#D9ED9D] space-y-3 sq-animate-pop">
                <p className="text-sm font-bold uppercase tracking-widest text-[#282339]/75">
                  {champions.length > 1 ? 'Joint Champions' : '1st Place · Quest Masters'}
                </p>
                <h2 className="text-5xl sm:text-7xl font-display font-extrabold">
                  {champions.map((c) => c.team.name).join(' & ')}
                </h2>
                <p className="font-mono font-extrabold text-4xl text-[#7655B5] tabular-nums">
                  {champions[0].totalXp} XP
                </p>
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-5">
              {room.finaleRevealStep >= 2 && secondPlace.length > 0 && (
                <div className="sq-card p-7 bg-[#DCEAF9] space-y-2 sq-animate-pop">
                  <p className="text-xs font-bold uppercase tracking-widest">2nd Place</p>
                  <h3 className="text-3xl font-display font-extrabold">
                    {secondPlace.map((c) => c.team.name).join(' & ')}
                  </h3>
                  <p className="font-mono font-bold text-2xl tabular-nums">{secondPlace[0].totalXp} XP</p>
                </div>
              )}

              {room.finaleRevealStep >= 1 && thirdPlace.length > 0 && (
                <div className="sq-card p-7 bg-[#F8DCD6] space-y-2 sq-animate-pop">
                  <p className="text-xs font-bold uppercase tracking-widest">3rd Place</p>
                  <h3 className="text-3xl font-display font-extrabold">
                    {thirdPlace.map((c) => c.team.name).join(' & ')}
                  </h3>
                  <p className="font-mono font-bold text-2xl tabular-nums">{thirdPlace[0].totalXp} XP</p>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
