import React, { useEffect, useState } from 'react';
import { ArrowLeft, Lock, LogOut, AlertCircle, ShieldCheck } from 'lucide-react';
import { SidequestLogo } from '../components/SidequestLogo';
import {
  getSupabaseClient,
  isSupabaseConfigured,
  supabaseConfigError,
  verifyHostAdmin,
} from '../services/supabaseClient';
import {
  createLiveRoom,
  getLastRoomCode,
  listHostRoomsFromSupabase,
  loadRoom,
  type HostRoomSummary,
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
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [checkingSession, setCheckingSession] = useState(isSupabaseConfigured);
  const [verifiedHost, setVerifiedHost] = useState<VerifiedHost | null>(null);
  const [recentRooms, setRecentRooms] = useState<HostRoomSummary[]>([]);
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
        if (!user) return;
        const check = await verifyHostAdmin(client, user);
        if (active && check.allowed) {
          setVerifiedHost({ id: user.id, email: check.email ?? user.email ?? 'Host Admin' });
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
        setError(check.errorMessage ?? 'This account is not listed in app_admins.');
        setLoading(false);
        return;
      }

      setVerifiedHost({ id: data.user.id, email: check.email ?? data.user.email ?? 'Host Admin' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!verifiedHost) {
      setRecentRooms([]);
      return;
    }
    let active = true;
    listHostRoomsFromSupabase(verifiedHost.id).then((rows) => {
      if (active) setRecentRooms(rows);
    });
    return () => {
      active = false;
    };
  }, [verifiedHost]);

  const handleCreateLiveRoom = async () => {
    if (!verifiedHost) return;
    setError(null);
    setCreatingRoom(true);
    try {
      const room = await createLiveRoom({
        title: 'SIDEQUEST Live Event',
        teamCount: 5,
        hostUserId: verifiedHost.id,
      });
      navigate(`#/host/${room.code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create room in Supabase.');
    } finally {
      setCreatingRoom(false);
    }
  };

  const lastRoomCode = (() => {
    const code = getLastRoomCode();
    return code && loadRoom(code) ? code : null;
  })();

  const handleResumeLastRoom = () => {
    if (!verifiedHost || !lastRoomCode) return;
    navigate(`#/host/${lastRoomCode}`);
  };

  const handleSignOut = async () => {
    const client = getSupabaseClient();
    if (client) await client.auth.signOut();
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

                {error && (
                  <div className="p-3 rounded-xl border-2 border-[#282339] bg-[#F8DCD6] text-xs font-bold break-words">
                    {error}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleCreateLiveRoom}
                  disabled={creatingRoom}
                  className="sq-btn w-full bg-[#7655B5] text-white py-3 text-base"
                >
                  {creatingRoom ? 'Creating Room in Supabase…' : 'Create Live Room'}
                </button>

                {recentRooms.length > 0 ? (
                  <div className="space-y-2 pt-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#282339]/60">
                      Your Supabase Rooms
                    </p>
                    <div className="space-y-1.5 max-h-44 overflow-y-auto">
                      {recentRooms.map((r) => (
                        <button
                          key={r.code}
                          type="button"
                          onClick={() => navigate(`#/host/${r.code}`)}
                          className="sq-btn w-full justify-between bg-[#DCEAF9] px-3.5 py-2 text-xs"
                        >
                          <span className="truncate font-bold">{r.title}</span>
                          <span className="font-mono font-extrabold tracking-wider shrink-0">{r.code}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : lastRoomCode ? (
                  <button
                    type="button"
                    onClick={handleResumeLastRoom}
                    className="sq-btn w-full bg-[#DCEAF9] py-2.5 text-sm"
                  >
                    Resume Room {lastRoomCode}
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={handleSignOut}
                  className="sq-btn w-full bg-white py-2.5 text-xs"
                >
                  <LogOut className="w-4 h-4" /> Sign Out
                </button>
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
                    Sign in with your Supabase administrator account to create and manage live rooms.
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
            </>
          )}
        </div>
      </main>
    </div>
  );
};
