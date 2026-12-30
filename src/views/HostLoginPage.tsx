import React, { useState } from 'react';
import { ArrowLeft, Lock, PlayCircle, AlertCircle } from 'lucide-react';
import { SidequestLogo } from '../components/SidequestLogo';
import { getSupabaseClient, isSupabaseConfigured, supabaseConfigError } from '../services/supabaseClient';
import {
  createDemoRoomWith40Players,
  createRoom,
  getLastRoomCode,
  loadRoom,
  setPracticeAdminSignedIn,
} from '../services/gameStore';

interface HostLoginPageProps {
  navigate: (hash: string) => void;
}

export const HostLoginPage: React.FC<HostLoginPageProps> = ({ navigate }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLiveLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const client = getSupabaseClient();
    if (!client) {
      setError('Supabase is not configured yet. Use Practice Mode below to test every quest locally.');
      return;
    }
    setLoading(true);
    try {
      const { data, error: authErr } = await client.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (authErr || !data.user) {
        setError(authErr?.message ?? 'Invalid host credentials.');
        setLoading(false);
        return;
      }
      // Verify server-side app_admins allowlist
      const { data: isAdminRow, error: adminErr } = await client
        .from('app_admins')
        .select('user_id')
        .eq('user_id', data.user.id)
        .maybeSingle();

      if (adminErr || !isAdminRow) {
        await client.auth.signOut();
        setError('This account is not listed in app_admins. Add your User UID in Supabase SQL Editor.');
        setLoading(false);
        return;
      }

      const room = createRoom({
        title: 'SIDEQUEST Live Event',
        mode: 'live',
        teamCount: 5,
        hostUserId: data.user.id,
      });
      navigate(`#/host/${room.code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  const handlePracticeEnter = (withDemoPlayers: boolean) => {
    setPracticeAdminSignedIn(true);
    const last = getLastRoomCode();
    if (!withDemoPlayers && last && loadRoom(last)) {
      navigate(`#/host/${last}`);
      return;
    }
    const room = withDemoPlayers
      ? createDemoRoomWith40Players()
      : createRoom({ title: 'Practice Event', mode: 'practice', teamCount: 5 });
    navigate(`#/host/${room.code}`);
  };

  return (
    <div className="min-h-screen bg-white text-[#282339] flex flex-col">
      <header className="max-w-5xl w-full mx-auto px-5 py-5 flex items-center justify-between">
        <button type="button" onClick={() => navigate('#/')} className="cursor-pointer">
          <SidequestLogo size="sm" />
        </button>
        <button type="button" onClick={() => navigate('#/')} className="sq-btn bg-white px-3.5 py-2 text-xs">
          <ArrowLeft className="w-4 h-4" /> Home
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-md space-y-6">
          <div className="sq-card p-7 space-y-5">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#7655B5] uppercase tracking-wider">
                <Lock className="w-3.5 h-3.5" /> Authorised Hosts Only
              </div>
              <h1 className="text-3xl font-display font-extrabold">Host Login</h1>
              <p className="text-sm text-[#282339]/75">
                Sign in with your Supabase administrator account to create and host live rooms.
              </p>
            </div>

            {!isSupabaseConfigured && (
              <div className="p-3.5 rounded-xl border-2 border-[#282339] bg-[#FAF0B8] text-xs font-medium flex gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{supabaseConfigError}</span>
              </div>
            )}

            {error && (
              <div className="p-3 rounded-xl border-2 border-[#282339] bg-[#F8DCD6] text-xs font-bold">
                {error}
              </div>
            )}

            <form onSubmit={handleLiveLogin} className="space-y-3.5">
              <div className="space-y-1">
                <label htmlFor="host-email" className="text-xs font-bold">Admin Email</label>
                <input
                  id="host-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="host@college.edu"
                  className="sq-input"
                  disabled={!isSupabaseConfigured}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="host-pass" className="text-xs font-bold">Password</label>
                <input
                  id="host-pass"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="sq-input"
                  disabled={!isSupabaseConfigured}
                />
              </div>
              <button
                type="submit"
                disabled={loading || !isSupabaseConfigured}
                className="sq-btn w-full bg-[#7655B5] text-white py-3 text-base"
              >
                {loading ? 'Verifying…' : 'Sign In & Host Live'}
              </button>
            </form>
          </div>

          <div className="sq-card p-6 bg-[#D9ED9D] space-y-3">
            <div className="flex items-center gap-2 font-display font-extrabold text-lg">
              <PlayCircle className="w-5 h-5" /> Practice Mode (Same Browser)
            </div>
            <p className="text-xs text-[#282339]/80 leading-relaxed">
              Demo room powered by localStorage + BroadcastChannel. Test all 5 quests, 40 simulated players, Common Display in a second tab, drawings, voting, and scoring before configuring Supabase.
            </p>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={() => handlePracticeEnter(true)}
                className="sq-btn flex-1 bg-white py-2.5 text-sm"
              >
                Start 40-Player Demo
              </button>
              <button
                type="button"
                onClick={() => handlePracticeEnter(false)}
                className="sq-btn bg-white px-4 py-2.5 text-sm"
              >
                Resume Last
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
