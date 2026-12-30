import React, { useState } from 'react';
import {
  ArrowRight,
  Monitor,
  Smartphone,
  Laptop,
  PlayCircle,
  Target,
  Palette,
  Lightbulb,
  MessageSquare,
  Zap,
  BookOpen,
} from 'lucide-react';
import { SidequestLogo } from '../components/SidequestLogo';
import { getAllQuests } from '../engine/registry';
import { createDemoRoomWith40Players } from '../services/gameStore';

interface LandingPageProps {
  navigate: (hash: string) => void;
}

const ICON_MAP: Record<string, React.ReactNode> = {
  Target: <Target className="w-6 h-6" />,
  Palette: <Palette className="w-6 h-6" />,
  Lightbulb: <Lightbulb className="w-6 h-6" />,
  MessageSquare: <MessageSquare className="w-6 h-6" />,
  Zap: <Zap className="w-6 h-6" />,
};

export const LandingPage: React.FC<LandingPageProps> = ({ navigate }) => {
  const [roomCode, setRoomCode] = useState('');
  const quests = getAllQuests();

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const code = roomCode.trim().toUpperCase();
    if (!code) {
      navigate('#/play');
      return;
    }
    navigate(`#/play/${code}`);
  };

  const handleLaunchPractice = () => {
    const room = createDemoRoomWith40Players();
    navigate(`#/host/${room.code}`);
  };

  return (
    <div className="min-h-screen bg-white text-[#282339] flex flex-col">
      {/* Clean 3-zone top bar */}
      <header className="w-full max-w-6xl mx-auto px-5 sm:px-8 py-5 flex items-center justify-between gap-8">
        <a
          href="#/"
          onClick={(e) => {
            e.preventDefault();
            navigate('#/');
          }}
          className="shrink-0"
        >
          <SidequestLogo size="sm" />
        </a>

        <nav className="hidden md:flex items-center gap-7 text-sm font-bold text-[#282339]/80">
          <a href="#quests" className="hover:text-[#7655B5] transition-colors whitespace-nowrap shrink-0">
            Quests
          </a>
          <a href="#how-it-works" className="hover:text-[#7655B5] transition-colors whitespace-nowrap shrink-0">
            How It Works
          </a>
          <button
            type="button"
            onClick={() => navigate('#/setup')}
            className="hover:text-[#7655B5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Setup Guide
          </button>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => navigate('#/login')}
            className="sq-btn bg-white px-4 py-2 text-sm"
          >
            Host Login
          </button>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="max-w-6xl mx-auto px-5 sm:px-8 pt-10 pb-16 sm:pt-14 sm:pb-20 sq-dots-bg rounded-3xl">
          <div className="grid lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="pt-1">
                <SidequestLogo size="xl" />
              </div>

              <div className="space-y-3">
                <h1 className="text-4xl sm:text-6xl font-display font-extrabold tracking-tight leading-[1.05] text-[#282339]">
                  Life isn’t on the syllabus.
                </h1>
                <p className="text-lg sm:text-xl text-[#282339]/75 font-medium max-w-xl leading-relaxed">
                  An interactive game show where teamwork, creativity and quick thinking take centre stage.
                </p>
              </div>

              {/* Primary player action */}
              <form
                onSubmit={handleJoin}
                className="flex flex-col sm:flex-row gap-3 max-w-md pt-2"
              >
                <input
                  type="text"
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                  placeholder="Enter room code"
                  maxLength={8}
                  aria-label="Room code"
                  className="sq-input font-mono font-bold uppercase tracking-widest text-base sm:text-lg"
                />
                <button
                  type="submit"
                  className="sq-btn bg-[#7655B5] text-white px-6 py-3.5 text-base shrink-0"
                >
                  Join Game
                  <ArrowRight className="w-5 h-5" />
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-4 pt-1 text-sm font-bold">
                <button
                  type="button"
                  onClick={() => navigate('#/login')}
                  className="text-[#282339] underline decoration-2 decoration-[#7655B5] underline-offset-4 hover:text-[#7655B5] cursor-pointer"
                >
                  Host Login
                </button>
                <span className="text-[#282339]/30" aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={handleLaunchPractice}
                  className="inline-flex items-center gap-1.5 text-[#7655B5] hover:underline underline-offset-4 cursor-pointer"
                >
                  <PlayCircle className="w-4 h-4" />
                  Try Practice Mode (40-Player Demo)
                </button>
              </div>
            </div>

            {/* Playful Hero Show Card */}
            <div className="lg:col-span-5">
              <div className="sq-card p-6 bg-[#D9ED9D] rotate-[1.2deg] space-y-5">
                <div className="flex items-center justify-between text-xs font-bold text-[#282339]/75 uppercase tracking-wider">
                  <span>Think. Play. Level up.</span>
                  <span className="font-mono">Live Show</span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="sq-card-sm p-4 bg-white">
                    <div className="font-mono font-extrabold text-3xl tabular-nums">5</div>
                    <div className="text-xs font-bold text-[#282339]/70 mt-0.5">Original Quests</div>
                  </div>
                  <div className="sq-card-sm p-4 bg-[#E6DBFA]">
                    <div className="font-mono font-extrabold text-3xl tabular-nums">40+</div>
                    <div className="text-xs font-bold text-[#282339]/70 mt-0.5">Pilot Players</div>
                  </div>
                  <div className="sq-card-sm p-4 bg-[#FAF0B8]">
                    <div className="font-mono font-extrabold text-3xl tabular-nums">3</div>
                    <div className="text-xs font-bold text-[#282339]/70 mt-0.5">Synced Screens</div>
                  </div>
                  <div className="sq-card-sm p-4 bg-[#F8DCD6]">
                    <div className="font-mono font-extrabold text-3xl tabular-nums">0</div>
                    <div className="text-xs font-bold text-[#282339]/70 mt-0.5">Boring Slides</div>
                  </div>
                </div>
                <p className="text-sm font-bold text-[#282339]/85 leading-snug">
                  One modular platform built for auditoriums, college fests, and fast-moving team days — no account required for players.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Five Quests Showcase */}
        <section id="quests" className="max-w-6xl mx-auto px-5 sm:px-8 py-16 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1.5">
              <p className="text-sm font-bold text-[#7655B5]">First Edition Lineup</p>
              <h2 className="text-3xl sm:text-5xl font-display font-extrabold tracking-tight">
                Five Quests. Zero Syllabus.
              </h2>
            </div>
            <p className="text-sm font-medium text-[#282339]/70 max-w-sm">
              Pick all five or build a custom event lineup in minutes — every quest is a plug-and-play module.
            </p>
          </div>

          <div className="grid md:grid-cols-6 gap-5">
            {quests.map((q, idx) => {
              const spanClass = idx < 2 ? 'md:col-span-3' : 'md:col-span-2';
              return (
                <article
                  key={q.id}
                  className={`sq-card p-6 flex flex-col justify-between gap-5 ${spanClass}`}
                  style={{ backgroundColor: q.visualIdentity.pastelBg }}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#282339]/70">
                      <span>{q.visualIdentity.badgeLabel}</span>
                      <span className="font-mono tabular-nums">{q.estimatedDurationMin} min</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="w-11 h-11 rounded-xl border-2 border-[#282339] bg-white flex items-center justify-center shrink-0">
                        {ICON_MAP[q.visualIdentity.iconName] ?? <Target className="w-6 h-6" />}
                      </span>
                      <h3 className="text-2xl font-display font-extrabold leading-tight">
                        {q.name}
                      </h3>
                    </div>
                    <p className="text-sm font-bold text-[#282339]/90">{q.shortTagline}</p>
                    <p className="text-sm text-[#282339]/75 leading-relaxed">{q.description}</p>
                  </div>
                  <div className="text-xs font-bold text-[#282339]/70 border-t-2 border-[#282339]/15 pt-3">
                    {q.categories.join(' · ')}
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Three-screen synchronized architecture */}
        <section id="how-it-works" className="max-w-6xl mx-auto px-5 sm:px-8 pb-20 space-y-8">
          <div className="space-y-1.5">
            <p className="text-sm font-bold text-[#7655B5]">How It Plays Live</p>
            <h2 className="text-3xl sm:text-4xl font-display font-extrabold tracking-tight">
              Three Screens. One Synced Game Show.
            </h2>
          </div>

          <div className="grid md:grid-cols-3 gap-5">
            <div className="sq-card p-6 space-y-3">
              <Laptop className="w-8 h-8 text-[#7655B5]" />
              <h3 className="font-display font-extrabold text-xl">Host Console</h3>
              <p className="text-sm text-[#282339]/75 leading-relaxed">
                Manage rooms, build custom drag-and-drop quest lineups, save event templates, approve answers, adjust XP, and control every reveal from a laptop.
              </p>
            </div>
            <div className="sq-card p-6 space-y-3 bg-[#DCEAF9]">
              <Monitor className="w-8 h-8 text-[#282339]" />
              <h3 className="font-display font-extrabold text-xl">Common Display</h3>
              <p className="text-sm text-[#282339]/80 leading-relaxed">
                Built for projectors and auditoriums. Shows the QR code, countdowns, live team progress, plot twists, Skills Unlocked, and Quest Masters confetti finale.
              </p>
            </div>
            <div className="sq-card p-6 space-y-3 bg-[#E6DBFA]">
              <Smartphone className="w-8 h-8 text-[#282339]" />
              <h3 className="font-display font-extrabold text-xl">Player Phones</h3>
              <p className="text-sm text-[#282339]/80 leading-relaxed">
                Scan the QR code and enter a name — no signup required. Claim categories, tap colour tokens, sketch drawings, vote anonymously, and reconnect seamlessly.
              </p>
            </div>
          </div>

          <div className="sq-card p-6 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="font-display font-extrabold text-xl">Ready to host your own event?</h3>
              <p className="text-sm text-[#282339]/75">
                Deploy free on GitHub Pages + Supabase right from your browser, or test every quest right now in Practice Mode.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <button
                type="button"
                onClick={() => navigate('#/setup')}
                className="sq-btn bg-white px-4 py-2.5 text-sm"
              >
                <BookOpen className="w-4 h-4" />
                Setup Guide
              </button>
              <button
                type="button"
                onClick={handleLaunchPractice}
                className="sq-btn bg-[#D9ED9D] px-5 py-2.5 text-sm"
              >
                Launch Practice Room
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t-2 border-[#282339] bg-white">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-sm font-medium text-[#282339]/70">
          <div className="font-display font-bold text-[#282339]">SIDEQUEST · Think. Play. Level up.</div>
          <div className="flex items-center gap-5">
            <button type="button" onClick={() => navigate('#/play')} className="hover:text-[#7655B5] cursor-pointer">
              Join Game
            </button>
            <button type="button" onClick={() => navigate('#/login')} className="hover:text-[#7655B5] cursor-pointer">
              Host Login
            </button>
            <button type="button" onClick={() => navigate('#/setup')} className="hover:text-[#7655B5] cursor-pointer">
              Setup Guide
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
