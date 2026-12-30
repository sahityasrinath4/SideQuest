import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const env = typeof import.meta !== 'undefined' ? (import.meta as { env?: Record<string, string | undefined> }).env : undefined;
const supabaseUrl = env?.VITE_SUPABASE_URL;
const supabaseKey = env?.VITE_SUPABASE_PUBLISHABLE_KEY;

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseKey &&
    !supabaseUrl.includes('YOUR_PROJECT_REF') &&
    !supabaseKey.includes('YOUR_SUPABASE_')
);

export const supabaseConfigError = !isSupabaseConfigured
  ? 'Live multiplayer requires VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY. Practice Mode works locally in your browser until Supabase is configured.'
  : null;

export const supabaseProjectHost = (() => {
  if (!supabaseUrl) return null;
  try {
    return new URL(supabaseUrl).host;
  } catch {
    return null;
  }
})();

export interface HostAdminCheckResult {
  allowed: boolean;
  email?: string;
  errorMessage?: string;
}

export async function verifyHostAdmin(
  client: SupabaseClient,
  user: { id: string; email?: string | null }
): Promise<HostAdminCheckResult> {
  const { data: adminRow, error: tableErr } = await client
    .from('app_admins')
    .select('user_id, email')
    .eq('user_id', user.id)
    .maybeSingle();

  if (adminRow) {
    return { allowed: true, email: adminRow.email ?? user.email ?? 'Host Admin' };
  }

  // Fallback to SECURITY DEFINER RPC in case direct table SELECT grants/policies are misconfigured
  const { data: rpcIsAdmin, error: rpcErr } = await client.rpc('is_app_admin');
  if (!rpcErr && rpcIsAdmin === true) {
    return { allowed: true, email: user.email ?? 'Host Admin' };
  }

  if (tableErr) {
    const projectHint = supabaseProjectHost ? ` (project: ${supabaseProjectHost})` : '';
    const rpcDetail = rpcErr ? ` | RPC: ${rpcErr.message}` : '';
    return {
      allowed: false,
      errorMessage: `Unable to verify app_admins${projectHint}: ${tableErr.message}${rpcDetail}`,
    };
  }

  if (rpcErr) {
    const projectHint = supabaseProjectHost ? ` (project: ${supabaseProjectHost})` : '';
    return {
      allowed: false,
      errorMessage: `No row matched UID ${user.id} in app_admins${projectHint}. RPC check failed: ${rpcErr.message}`,
    };
  }

  const projectHint = supabaseProjectHost ? ` on ${supabaseProjectHost}` : '';
  return {
    allowed: false,
    errorMessage: `Signed in as ${user.email ?? 'unknown'} (UID: ${user.id}), but no matching row exists in app_admins${projectHint}. Verify the row's user_id matches this UID and that your app points to the same Supabase project.`,
  };
}

let clientInstance: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured || !supabaseUrl || !supabaseKey) return null;
  if (!clientInstance) {
    clientInstance = createClient(supabaseUrl, supabaseKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    });
  }
  return clientInstance;
}
