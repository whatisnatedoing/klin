import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { publicEnv } from '@/lib/env';

/**
 * The Supabase client bound to the signed-in admin's own session (cookies). It uses the public anon key, so every RPC it makes runs as that admin with their
 * own JWT: the database checks role and aal2 itself. This is the only client used for admin_* calls.
 */
export async function createSupabaseServer() {
  const { url, anon } = publicEnv();
  const store = await cookies();
  return createServerClient(url, anon, {
    cookies: {
      getAll: () => store.getAll(),
      setAll(list) {
        // Server Components cannot set cookies; the proxy has already refreshed the session for them. Actions and route handlers can.
        try { for (const { name, value, options } of list) store.set(name, value, options); } catch { /* read-only context */ }
      },
    },
    auth: { autoRefreshToken: false, detectSessionInUrl: false },
  });
}
