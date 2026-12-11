// RevenueCat calls this when a subscription changes. RevenueCat lets you set the value of the Authorization header it sends,
// and that value is our shared secret. With no secret set, every request is refused.
import { fail, json, safeEqual } from '../_shared/http.ts';
import { toApply, type Apply } from '../_shared/revenuecat.ts';

export type Deps = { secret: () => string | undefined; apply: (a: Apply) => Promise<{ error: string | null }> };

export async function handle(req: Request, d: Deps): Promise<Response> {
  if (req.method !== 'POST') return fail('method_not_allowed', 405);
  const secret = d.secret();
  if (!secret) return fail('not_set_up', 503);
  const given = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!given || !safeEqual(given, secret)) return fail('unauthorized', 401);

  let body: unknown;
  try { body = await req.json(); } catch { return fail('bad_request', 400); }
  const out = toApply((body as { event?: unknown } | null)?.event);
  // Events we do not use are answered with success, so RevenueCat does not keep sending them again.
  if (out.kind === 'ignore') return json({ ok: true, ignored: out.why });
  const { error } = await d.apply(out.args);
  // A failure here is ours, so say so and RevenueCat will try again later.
  if (error) return fail('try_again', 500);
  return json({ ok: true });
}
