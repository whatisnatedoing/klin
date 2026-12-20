import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { publicEnv } from '@/lib/env';

/**
 * The service-role client. It bypasses row security, so it is imported in exactly one place: app/api/evidence/route.ts, and only after
 * admin_log_evidence_access has succeeded as the admin. `server-only` makes the build fail if a client component ever imports this file.
 * It is created per call and never holds a session.
 */
export function createServiceClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error('SUPABASE_SERVICE_ROLE_KEY is not set.');
  return createClient(publicEnv().url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
}
