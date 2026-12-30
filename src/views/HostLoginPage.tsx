import React, { useEffect, useState } from 'react';
import { ArrowLeft, Lock, LogOut, PlayCircle, AlertCircle, ShieldCheck } from 'lucide-react';
import { SidequestLogo } from '../components/SidequestLogo';
import {
  getSupabaseClient,
  isSupabaseConfigured,
  supabaseConfigError,
  verifyHostAdmin,
} from '../services/supabaseClient';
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

interface VerifiedHost {
  id: string;
  email: string;
}

export const HostLoginPage: React.FC<HostLoginPageProps> = ({ navigate }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(isSupabaseConfigured);
  const [verifiedHost, setVerifiedHost] = useState<VerifiedHost | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const client = getSupabaseClient();
    if (!client) {
      setCheckingSession(false);
      return;
    }
    let active = true;
    (async () => {
      try {
        const { data } = await client.auth.getSession();
        const user = data.session?.user;
        if (!user) {
          setPracticeAdminSignedIn(false);
          return;
        }
        const check = await verifyHostAdmin(client, user);
        if (active && check.allowed) {
          setPracticeAdminSignedIn(true);
          setVerifiedHost({ id: user.id, email: check.email ?? user.email ?? 'Host Admin' });
        } else if (active) {
          setPracticeAdminSignedIn(false);
        }
      } finally {
        if (active) setCheckingSession(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleLiveLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const client = getSupabaseClient();
    if (!client) {
      setError('Supabase is not configured yet.');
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
      // Verify server-side app_admins allowlist (with RPC fallback + clear diagnostics)
      const check = await verifyHostAdmin(client, data.user);
      if (!check.allowed) {
        await client.auth.signOut();
        setPracticeAdminSignedIn(false);
        setError(check.errorMessage ?? 'This account is not listed in app_admins.');
        setLoading(false);
        return;
      }

      setPracticeAdminSignedIn(true);
      setVerifiedHost({ id: data.user.id, email: check.email ?? data.user.email ?? 'Host Admin' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateLiveRoom = () => {
    if (!verifiedHost) return;
    const room = createRoom({
      title: 'SIDEQUEST Live Event',
      mode: 'live',
      teamCount: 5,
      hostUserId: verifiedHost.id,
    });
    navigate(`#/host/${room.code}`);
  };

  const handlePracticeEnter = (withDemoPlayers: boolean) => {
    if (isSupabaseConfigured && !verifiedHost) {
      setError('Only an authorised signed-in host can access Practice Demo.');
      return;
    }
    setPracticeAdminSignedIn(true);
    const last = getLastRoomCode();
    if (!withDemoPlayers && last && loadRoom(last)) {
      navigate(`#/host/${last}`);
      return;
    }
    const room = withDemoPlayers
      ? createDemoRoomWith40Players()
      : createRoom({
          title: 'Practice Event',
          mode: 'practice',
          teamCount: 5,
          hostUserId: verifiedHost?.id ?? 'practice-host',
        });
    navigate(`#/host/${room.code}`);
  };

  const handleSignOut = async () => {
    const client = getSupabaseClient();
    if (client) await client.auth.signOut();
    setPracticeAdminSignedIn(false);
    setVerifiedHost(null);
    setEmail('');
    setPassword('');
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
          {checkingSession ? (
            <div className="sq-card p-7 text-center text-sm font-bold text-[#282339]/75">
              Verifying host session…
            </div>
          ) : verifiedHost ? (
            <>
              <div className="sq-card p-7 space-y-5">
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#7655B5] uppercase tracking-wider">
                    <ShieldCheck className="w-4 h-4" /> Host Verified
                  </div>
                  <h1 className="text-3xl font-display font-extrabold">Host Workspace</h1>
                  <p className="text-xs font-mono text-[#282339]/75 break-all">
                    Signed in as {verifiedHost.email}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleCreateLiveRoom}
                  className="sq-btn w-full bg-[#7655B5] text-white py-3 text-base"
                >
                  Create Live Room
                </button>

                <button
                  type="button"
                  onClick={handleSignOut}
                  className="sq-btn w-full bg-white py-2.5 text-xs"
                >
                  <LogOut className="w-4 h-4" /> Sign Out
                </button>
              </div>

              <div className="sq-card p-6 bg-[#D9ED9D] space-y-3">
                <div className="flex items-center gap-2 font-display font-extrabold text-lg">
                  <PlayCircle className="w-5 h-5" /> Practice Demo (Host Only)
                </div>
                <p className="text-xs text-[#282339]/80 leading-relaxed">
                  Private browser-local demo room with 40 simulated players. Accessible only while signed in as the authorised host.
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
            </>
          ) : (
            <>
              <div className="sq-card p-7 space-y-5">
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#7655B5] uppercase tracking-wider">
                    <Lock className="w-3.5 h-3.5" /> Authorised Hosts Only
                  </div>
                  <h1 className="text-3xl font-display font-extrabold">Host Login</h1>
                  <p className="text-sm text-[#282339]/75">
                    Sign in with your Supabase administrator account to host live events or access the private Practice Demo.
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
                    {loading ? 'Verifying…' : 'Sign In as Host'}
                  </button>
                </form>
              </div>

              {isSupabaseConfigured ? (
                <div className="sq-card p-5 bg-[#F3F1F7] flex items-start gap-3 text-xs font-medium text-[#282339]/80">
                  <Lock className="w-4 h-4 text-[#7655B5] shrink-0 mt-0.5" />
                  <span>
                    <strong>Practice Demo is locked:</strong> sign in with your authorised host account above to create a live room or launch the 40-player practice demo.
                  </span>
                </div>
              ) : (
                <div className="sq-card p-5 bg-[#FAF0B8]/55 space-y-2.5 text-xs">
                  <div className="flex items-center gap-2 font-display font-extrabold text-sm">
                    <PlayCircle className="w-4 h-4" /> Unconfigured Local Preview Only
                  </div>
                  <p className="text-[#282339]/80">
                    Supabase environment variables are not set in this preview. Once deployed with Supabase configured, Practice Demo is strictly locked behind your host login.
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handlePracticeEnter(true)}
                      className="sq-btn flex-1 bg-white py-2 text-xs"
                    >
                      Start Local Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePracticeEnter(false)}
                      className="sq-btn bg-white px-3 py-2 text-xs"
                    >
                      Resume Last
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
};
