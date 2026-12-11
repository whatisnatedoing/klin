// send-push: sends the notifications waiting in the push queue. Called by the database the moment something is queued, and by
// the scheduler every minute (which also queues calendar reminders that have come due and checks Expo's receipts). It never
// takes a request from the app. It authenticates with a shared secret in constant time; with none set it refuses everything.
//
// Response: counts only. No names, tokens, titles or ids leave this function, including into its logs.
import { runPush, type Counts, type Deps } from '../_shared/push.ts';
import { fail, json, safeEqual } from '../_shared/http.ts';

export async function handle(req: Request, secret: string | undefined, deps: () => Deps): Promise<Response> {
  if (req.method !== 'POST') return fail('method_not_allowed', 405);
  if (!secret) { console.error('send-push: PUSH_SECRET is not set'); return fail('server_error', 500); }
  const given = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!given || !safeEqual(given, secret)) return fail('unauthorized', 401);

  try {
    const counts: Counts = await runPush(deps());
    return json({ ok: true, ...counts });
  } catch (e) {
    console.error('send-push failed', { reason: e instanceof Error ? e.message : 'unknown' });
    return fail('server_error', 500);
  }
}
