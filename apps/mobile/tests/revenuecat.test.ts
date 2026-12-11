import { describe, expect, it } from 'vitest';
import { handle } from '../../../supabase/functions/revenuecat-webhook/handler';
import { toApply, userOf, type Apply } from '../../../supabase/functions/_shared/revenuecat';

const U = '3f6e2f0e-2a4b-4b1a-9a53-3b1c8f0d1e11';
const AT = Date.parse('2026-12-09T10:00:00Z');
const ev = (o: Record<string, unknown> = {}) => ({ id: 'e1', type: 'INITIAL_PURCHASE', app_user_id: U, product_id: 'klin_plus_monthly', entitlement_ids: ['plus'], store: 'APP_STORE', environment: 'PRODUCTION', period_type: 'NORMAL', event_timestamp_ms: AT, expiration_at_ms: AT + 30 * 86_400_000, ...o });
const args = (o: Record<string, unknown> = {}): Apply => { const r = toApply(ev(o)); if (r.kind !== 'apply') throw new Error(`ignored: ${r.why}`); return r.args; };

describe('RevenueCat events', () => {
  it('records a purchase for our user', () => {
    expect(args()).toMatchObject({ p_user: U, p_product: 'klin_plus_monthly', p_store: 'app_store', p_status: 'active', p_period_end: '2027-01-08T10:00:00.000Z', p_event_id: 'e1', p_environment: 'production' });
  });
  it('knows a trial, a renewal, and the Play Store', () => {
    expect(args({ period_type: 'TRIAL' }).p_status).toBe('trial');
    expect(args({ type: 'RENEWAL' }).p_status).toBe('active');
    expect(args({ store: 'PLAY_STORE', environment: 'SANDBOX' })).toMatchObject({ p_store: 'play_store', p_environment: 'sandbox' });
    expect(args({ store: 'AMAZON' }).p_store).toBe('other');
  });
  it('cancelling keeps access to the end of the paid time, and a refund does not', () => {
    const c = args({ type: 'CANCELLATION', cancel_reason: 'UNSUBSCRIBE' });
    expect(c).toMatchObject({ p_status: 'cancelled', p_period_end: '2027-01-08T10:00:00.000Z', p_cancelled_at: '2026-12-09T10:00:00.000Z' });
    const r = args({ type: 'CANCELLATION', cancel_reason: 'CUSTOMER_SUPPORT' });
    expect(r).toMatchObject({ p_status: 'refunded', p_period_end: '2026-12-09T10:00:00.000Z' });
  });
  it('a billing problem lasts to the end of the grace period', () => {
    expect(args({ type: 'BILLING_ISSUE', grace_period_expiration_at_ms: AT + 5 * 86_400_000 })).toMatchObject({ p_status: 'billing_retry', p_period_end: '2026-12-14T10:00:00.000Z' });
  });
  it('expiry and pausing end it', () => {
    expect(args({ type: 'EXPIRATION', expiration_at_ms: AT - 1000 })).toMatchObject({ p_status: 'expired', p_period_end: '2026-12-09T09:59:59.000Z' });
    expect(args({ type: 'SUBSCRIPTION_PAUSED' }).p_status).toBe('expired');
  });
  it('finds our user among the aliases, and ignores anonymous ids', () => {
    expect(userOf({ app_user_id: '$RCAnonymousID:abc', aliases: ['$RCAnonymousID:abc', U.toUpperCase()] })).toBe(U);
    expect(userOf({ app_user_id: '$RCAnonymousID:abc' })).toBeNull();
    expect(toApply(ev({ app_user_id: '$RCAnonymousID:abc' }))).toEqual({ kind: 'ignore', why: 'no_user' });
  });
  it('ignores what it does not use', () => {
    expect(toApply(ev({ type: 'TEST' }))).toEqual({ kind: 'ignore', why: 'test' });
    expect(toApply(ev({ entitlement_ids: ['other'] }))).toEqual({ kind: 'ignore', why: 'not_plus' });
    expect(toApply(ev({ type: 'INVOICE_ISSUANCE' }))).toEqual({ kind: 'ignore', why: 'unhandled_type' });
    expect(toApply(ev({ id: undefined }))).toEqual({ kind: 'ignore', why: 'incomplete' });
    expect(toApply(ev({ expiration_at_ms: undefined }))).toEqual({ kind: 'ignore', why: 'no_end' });
    expect(toApply(null)).toEqual({ kind: 'ignore', why: 'not_an_event' });
    expect(toApply('x')).toEqual({ kind: 'ignore', why: 'not_an_event' });
  });
});

describe('revenuecat-webhook', () => {
  const post = (body: unknown, auth: string | null = 'Bearer s3cret') => new Request('https://x.test/hook', { method: 'POST', body: JSON.stringify(body), headers: auth ? { authorization: auth } : {} });
  const deps = (over: Partial<{ secret: string | undefined; error: string | null }> = {}) => {
    const seen: Apply[] = [];
    return { seen, d: { secret: () => ('secret' in over ? over.secret : 's3cret'), apply: async (a: Apply) => { seen.push(a); return { error: over.error ?? null }; } } };
  };
  it('refuses everything with no secret set, and anyone without it', async () => {
    expect((await handle(post({ event: ev() }), deps({ secret: undefined }).d)).status).toBe(503);
    expect((await handle(post({ event: ev() }, null), deps().d)).status).toBe(401);
    expect((await handle(post({ event: ev() }, 'Bearer nope'), deps().d)).status).toBe(401);
    expect((await handle(new Request('https://x.test/hook'), deps().d)).status).toBe(405);
  });
  it('applies a good event', async () => {
    const { d, seen } = deps();
    const res = await handle(post({ event: ev() }), d);
    expect(res.status).toBe(200);
    expect(seen).toHaveLength(1);
    expect(seen[0]!.p_user).toBe(U);
  });
  it('accepts the secret with or without "Bearer"', async () => {
    expect((await handle(post({ event: ev() }, 's3cret'), deps().d)).status).toBe(200);
  });
  it('answers success for events it ignores, so they are not resent', async () => {
    const { d, seen } = deps();
    const res = await handle(post({ event: ev({ type: 'TEST' }) }), d);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ignored: 'test' });
    expect(seen).toHaveLength(0);
  });
  it('asks for a retry when the database fails, and rejects bad bodies', async () => {
    expect((await handle(post({ event: ev() }), deps({ error: 'boom' }).d)).status).toBe(500);
    expect((await handle(new Request('https://x.test/hook', { method: 'POST', body: 'not json', headers: { authorization: 'Bearer s3cret' } }), deps().d)).status).toBe(400);
  });
});
