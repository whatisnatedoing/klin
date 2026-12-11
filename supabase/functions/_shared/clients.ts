import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { need } from './http.ts';

const opts = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };

/** Full access. Only ever used inside functions that have already decided the caller may do the thing. */
export function adminClient(): SupabaseClient {
  return createClient(need('SUPABASE_URL'), need('SUPABASE_SERVICE_ROLE_KEY'), opts);
}

/** Acts as the caller: row level security and function grants apply exactly as they do in the app. */
export function userClient(req: Request): SupabaseClient {
  return createClient(need('SUPABASE_URL'), need('SUPABASE_ANON_KEY'), {
    ...opts,
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
}
