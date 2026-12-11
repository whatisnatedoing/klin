// purge-deleted: the daily clean-up. Called by the scheduler (pg_cron + pg_net, see supabase/functions/README.md),
// never by the app. It authenticates with a shared secret, compared in constant time; with no secret configured it
// refuses every request rather than running open.
//
//   removes accounts whose 14 day grace period has ended (files first, then the account)
//   removes ended spaces whose 30 day read-only window has closed (files first, then the space)
//   expires old invitations and discards spaces that were started but never joined
//
// Response: counts only. No names, ids or paths ever leave this function, including into its logs.
import type { Deps } from '../_shared/purge.ts';
import { runPurge } from '../_shared/purge.ts';
import { fail, json, safeEqual } from '../_shared/http.ts';

export async function handle(req: Request, secret: string | undefined, deps: () => Deps): Promise<Response> {
  if (req.method !== 'POST') return fail('method_not_allowed', 405);
  if (!secret) { console.error('purge-deleted: PURGE_SECRET is not set'); return fail('server_error', 500); }
  const given = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!given || !safeEqual(given, secret)) return fail('unauthorized', 401);

  let limit = 25;
  try {
    const body = await req.json();
    if (Number.isInteger(body?.limit)) limit = Math.min(Math.max(body.limit, 1), 100);
  } catch { /* an empty body is fine */ }

  try {
    return json({ ok: true, ...(await runPurge(deps(), limit)) });
  } catch (e) {
    console.error('purge-deleted failed', { reason: e instanceof Error ? e.message : 'unknown' });
    return fail('server_error', 500);
  }
}
