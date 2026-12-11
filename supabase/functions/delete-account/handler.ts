// delete-account: the one call the app makes when someone chooses "Delete account".
//
// The database does the real work (request_account_deletion: re-authentication check, end the space, disable devices,
// schedule the purge 14 days out). This function adds the one thing SQL cannot: signing the person out everywhere, so a
// phone left in a drawer stops working the moment they ask. Signing in again during the 14 days offers to restore.
//
// Body: none. Auth: the caller's own token. Response: { ok: true, scheduled_for } or { ok: false, error: <code> }.
import type { SupabaseClient } from '@supabase/supabase-js';
import { fail, json } from '../_shared/http.ts';

const KNOWN = new Set(['not_signed_in', 'no_profile', 'reauth_required']);

export type Clients = { user: (req: Request) => SupabaseClient; admin: () => SupabaseClient };

export async function handle(req: Request, clients: Clients): Promise<Response> {
  if (req.method !== 'POST') return fail('method_not_allowed', 405);
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return fail('not_signed_in', 401);

  const { data, error } = await clients.user(req).rpc('request_account_deletion');
  if (error) {
    // Pass through only the codes the app knows how to explain; anything else is ours to log, not theirs to see.
    if (KNOWN.has(error.message)) return fail(error.message, error.message === 'reauth_required' ? 403 : 401);
    console.error('delete-account rpc failed', { code: error.code });
    return fail('server_error', 500);
  }

  // The request is recorded. Ending sessions is best effort: failing here must not report the deletion as failed.
  let signedOut = true;
  const { error: outError } = await clients.admin().auth.admin.signOut(token, 'global');
  if (outError) { signedOut = false; console.error('delete-account signOut failed', { status: outError.status }); }

  return json({ ok: true, scheduled_for: (data as { scheduled_for: string }).scheduled_for, signed_out: signedOut });
}
