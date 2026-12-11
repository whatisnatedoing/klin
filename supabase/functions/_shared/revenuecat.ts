// RevenueCat tells us what happened to a subscription. This turns one of its events into the arguments for apply_subscription_event.
// Pure: no network and no database, so it is tested on its own.

export type Status = 'trial' | 'active' | 'grace' | 'billing_retry' | 'cancelled' | 'expired' | 'refunded';
export type Apply = {
  p_user: string; p_product: string; p_store: 'app_store' | 'play_store' | 'promotional' | 'other'; p_status: Status;
  p_period_end: string; p_cancelled_at: string | null; p_event_id: string; p_event_type: string; p_event_at: string; p_environment: 'production' | 'sandbox';
};
export type Outcome = { kind: 'apply'; args: Apply } | { kind: 'ignore'; why: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Ev = Record<string, unknown>;
const str = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const iso = (ms: number): string => new Date(ms).toISOString();

/** Our user id, which the app gives RevenueCat when it signs in. Anonymous ids ($RCAnonymousID:...) are not ours, but an alias can be. */
export function userOf(e: Ev): string | null {
  const candidates = [e.app_user_id, e.original_app_user_id, ...(Array.isArray(e.aliases) ? e.aliases : [])];
  for (const c of candidates) if (typeof c === 'string' && UUID.test(c)) return c.toLowerCase();
  return null;
}

const STORE: Record<string, Apply['p_store']> = { APP_STORE: 'app_store', MAC_APP_STORE: 'app_store', PLAY_STORE: 'play_store', PROMOTIONAL: 'promotional' };

export function toApply(event: unknown): Outcome {
  if (typeof event !== 'object' || event === null) return { kind: 'ignore', why: 'not_an_event' };
  const e = event as Ev;
  const type = str(e.type);
  if (!type) return { kind: 'ignore', why: 'no_type' };
  if (type === 'TEST') return { kind: 'ignore', why: 'test' };

  const entitlements = Array.isArray(e.entitlement_ids) ? e.entitlement_ids : Array.isArray(e.entitlement_id) ? e.entitlement_id : e.entitlement_id ? [e.entitlement_id] : [];
  if (!entitlements.includes('plus')) return { kind: 'ignore', why: 'not_plus' };

  const user = userOf(e);
  if (!user) return { kind: 'ignore', why: 'no_user' };
  const id = str(e.id), product = str(e.product_id), at = num(e.event_timestamp_ms);
  if (!id || !product || at === null) return { kind: 'ignore', why: 'incomplete' };

  const trial = e.period_type === 'TRIAL';
  const expires = num(e.expiration_at_ms), graceEnd = num(e.grace_period_expiration_at_ms);
  let status: Status;
  let end = expires;
  let cancelledAt: string | null = null;
  switch (type) {
    case 'INITIAL_PURCHASE': case 'RENEWAL': case 'UNCANCELLATION': case 'PRODUCT_CHANGE': case 'NON_RENEWING_PURCHASE': status = trial ? 'trial' : 'active'; break;
    case 'CANCELLATION':
      // A refund through the store's support is a cancellation with this reason: access ends now. Anything else lasts to the end of the paid period.
      if (e.cancel_reason === 'CUSTOMER_SUPPORT') { status = 'refunded'; end = at; } else status = 'cancelled';
      cancelledAt = iso(at); break;
    case 'BILLING_ISSUE': status = 'billing_retry'; end = graceEnd ?? expires; break;
    case 'EXPIRATION': case 'SUBSCRIPTION_PAUSED': status = 'expired'; end = expires ?? at; break;
    default: return { kind: 'ignore', why: 'unhandled_type' };
  }
  if (end === null) return { kind: 'ignore', why: 'no_end' };

  return { kind: 'apply', args: {
    p_user: user, p_product: product, p_store: STORE[String(e.store)] ?? 'other', p_status: status, p_period_end: iso(end), p_cancelled_at: cancelledAt,
    p_event_id: id, p_event_type: type, p_event_at: iso(at), p_environment: e.environment === 'SANDBOX' ? 'sandbox' : 'production',
  } };
}
