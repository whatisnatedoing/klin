// Klin Plus: what the two of you have, what each plan holds, and how to say so. No network, no screens.

export type PlanName = 'free' | 'plus';
export type MyPlan = {
  plan: PlanName; plus_until: string | null; covered_by: 'you' | 'partner' | null;
  memory_used_bytes: number; memory_limit_bytes: number; albums_used: number; albums_max: number; recap_days_max: number;
};
export type PlanLimits = { plan: PlanName; memory_storage_mb: number; albums_max: number; recap_days_max: number; ai_messages_per_day: number };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const dateWords = (iso: string): string => { const d = new Date(iso); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };

/** 412 MB, 1.5 GB, 25 GB. */
export function sizeWords(bytes: number): string {
  const mb = bytes / 1048576;
  if (mb < 1000) return `${Math.max(0, Math.round(mb))} MB`;
  const gb = bytes / 1073741824;
  return `${Number.isInteger(gb) || gb >= 10 ? Math.round(gb) : gb.toFixed(1)} GB`;
}

export const usedFraction = (used: number, limit: number): number => (limit <= 0 ? 1 : Math.min(1, Math.max(0, used / limit)));
export const storageLine = (p: Pick<MyPlan, 'memory_used_bytes' | 'memory_limit_bytes'>): string => `${sizeWords(p.memory_used_bytes)} of ${sizeWords(p.memory_limit_bytes)} used`;
/** 80% and over is worth a nudge. */
export const nearlyFull = (p: Pick<MyPlan, 'memory_used_bytes' | 'memory_limit_bytes'>): boolean => usedFraction(p.memory_used_bytes, p.memory_limit_bytes) >= 0.8;

/** The one line at the top of the Plus screen. */
export function headline(p: MyPlan, partner: string): { title: string; body: string } {
  if (p.plan === 'free') return { title: 'You are on Free', body: 'Everything in Klin works on Free. Plus gives you more room.' };
  const until = p.plus_until ? ` until ${dateWords(p.plus_until)}` : '';
  return p.covered_by === 'partner'
    ? { title: 'You have Klin Plus', body: `${partner} has Plus${until}, and it covers both of you.` }
    : { title: 'You have Klin Plus', body: `It covers both of you${until}.` };
}

export type Row = { what: string; free: string; plus: string };
/** The comparison, from the limits the server holds, so changing a limit changes the screen. */
export function comparison(free: PlanLimits, plus: PlanLimits): Row[] {
  const days = (n: number) => (n >= 365 ? 'Up to a year' : `Up to ${Math.floor(n / 30)} months`);
  return [
    { what: 'Memory storage', free: sizeWords(free.memory_storage_mb * 1048576), plus: sizeWords(plus.memory_storage_mb * 1048576) },
    { what: 'Albums', free: String(free.albums_max), plus: String(plus.albums_max) },
    { what: 'Recaps', free: days(free.recap_days_max), plus: days(plus.recap_days_max) },
  ];
}

/** Whether the app can sell Plus at all: it needs a store key and a real build. */
export const canSell = (a: { ios: string; android: string }, os: 'ios' | 'android', expoGo: boolean): boolean => !expoGo && (os === 'ios' ? a.ios : a.android).length > 10;

/** The two things a store tells us. A person who backs out of the store's own sheet has not failed at anything. */
export type PurchaseResult = 'bought' | 'cancelled' | 'failed' | 'pending';
