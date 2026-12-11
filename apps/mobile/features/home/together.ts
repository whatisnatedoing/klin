// Small, pure helpers for the Home screen so every case can be tested without a screen.

/** "Good morning" until noon, "Good afternoon" until 5pm, then "Good evening". Hour is 0 to 23 on the person's own clock. */
export function greeting(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

/** One capital letter for the name, or an empty string when there is nothing to show. Works with names that start with an accent or an emoji. */
export function initial(name: string | null | undefined): string {
  const first = Array.from((name ?? '').trim())[0];
  return first ? first.toLocaleUpperCase() : '';
}

export type Span = { years: number; months: number; days: number };

const parts = (iso: string) => iso.split('-').map(Number) as [number, number, number];

/** Whole calendar years and months since a date, and whole days. Compared by calendar date, so the time zone cannot move it. Null for a date that is in the future. */
export function sinceDate(iso: string, today: Date = new Date()): Span | null {
  const [y, m, d] = parts(iso);
  const ty = today.getFullYear(), tm = today.getMonth() + 1, td = today.getDate();
  const days = Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(y, m - 1, d)) / 86_400_000);
  if (days < 0) return null;
  let months = (ty - y) * 12 + (tm - m);
  if (td < d) months -= 1;
  return { years: Math.floor(months / 12), months: months % 12, days };
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "4 years, 9 months", "3 months", "12 days", or "Day one". */
export function togetherLabel(span: Span): string {
  const { years, months, days } = span;
  if (years > 0) return months > 0 ? `${plural(years, 'year', 'years')}, ${plural(months, 'month', 'months')}` : plural(years, 'year', 'years');
  if (months > 0) return plural(months, 'month', 'months');
  return days === 0 ? 'Day one' : plural(days, 'day', 'days');
}

/** 14 February 2022, from a YYYY-MM-DD date, without the time zone shifting the day. */
export function longDate(iso: string): string {
  const [y, m, d] = parts(iso);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/**
 * The three numbers on Home: whole years, whole months after those, and the days left over after the months.
 * A month counts once the day of the month is reached, exactly as `sinceDate` does, so the two always agree. Null for a future date.
 */
export function breakdown(iso: string, today: Date = new Date()): Span | null {
  const span = sinceDate(iso, today);
  if (!span) return null;
  const [y, m, d] = parts(iso);
  const total = span.years * 12 + span.months;
  const ay = y + Math.floor((m - 1 + total) / 12), am = (m - 1 + total) % 12;
  const anchorDay = Math.min(d, new Date(Date.UTC(ay, am + 1, 0)).getUTCDate());
  const anchor = Date.UTC(ay, am, anchorDay);
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return { years: span.years, months: span.months, days: Math.round((now - anchor) / 86_400_000) };
}

/** 1043 → "1,043". Whole numbers only. */
export const grouped = (n: number): string => String(Math.trunc(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
