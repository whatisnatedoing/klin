// Gives a person the ticket to join a call's room. Only the two people on a call, and only while it is ringing or going.
// The call is read as the caller (row level security), so the database decides who may ask; this function only signs.
import type { SupabaseClient } from '@supabase/supabase-js';
import { fail, json } from '../_shared/http.ts';
import { liveKitToken } from '../_shared/livekit.ts';

export type Env = { url: string | undefined; key: string | undefined; secret: string | undefined };
export type Deps = { user: (req: Request) => SupabaseClient; env: () => Env; now?: () => number };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function handle(req: Request, d: Deps): Promise<Response> {
  if (req.method !== 'POST') return fail('method_not_allowed', 405);
  const env = d.env();
  if (!env.url || !env.key || !env.secret) return fail('calls_not_set_up', 503);

  const sb = d.user(req);
  const { data: auth } = await sb.auth.getUser();
  const me = auth?.user?.id;
  if (!me) return fail('not_signed_in', 401);

  let id: unknown;
  try { id = ((await req.json()) as { call_id?: unknown }).call_id; } catch { return fail('bad_request', 400); }
  if (typeof id !== 'string' || !UUID.test(id)) return fail('bad_request', 400);

  const { data: call, error } = await sb.from('calls').select('id, caller_id, callee_id, status, kind').eq('id', id).maybeSingle();
  if (error) return fail('try_again', 503);
  if (!call || (call.caller_id !== me && call.callee_id !== me)) return fail('not_found', 404);
  if (call.status !== 'ringing' && call.status !== 'answered') return fail('call_over', 409);
  // The person called joins only once they have answered. The caller joins while it rings, so they are already there when the other picks up.
  if (call.callee_id === me && call.status !== 'answered') return fail('not_answered', 409);

  const token = await liveKitToken({ apiKey: env.key, apiSecret: env.secret, identity: me, room: call.id as string, ttlSeconds: 3600, ...(d.now ? { now: d.now() } : {}) });
  return json({ ok: true, url: env.url, token, kind: call.kind });
}
