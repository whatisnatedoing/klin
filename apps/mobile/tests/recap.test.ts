import { describe, expect, it } from 'vitest';
import { isQuiet, lastAnniversary, lines, periods, spanOf, type Recap } from '../features/recap/state';

const zero: Recap = { memories: 0, photos: 0, videos: 0, hearted: 0, bucket_done: 0, places_visited: 0, shared_events: 0, milestones: 0, messages: 0, days_talked: 0, top_memory_id: null, top_memory_title: null };

describe('recap periods', () => {
  it('this month runs from the first to today', () => { expect(spanOf('this_month', '2026-12-08')).toEqual({ from: '2026-12-01', to: '2026-12-08', label: 'December 2026' }); });
  it('last month is the whole month, across a year end', () => {
    expect(spanOf('last_month', '2026-12-08')).toMatchObject({ from: '2026-11-01', to: '2026-11-30' });
    expect(spanOf('last_month', '2027-01-03')).toMatchObject({ from: '2026-12-01', to: '2026-12-31', label: 'December 2026' });
    expect(spanOf('last_month', '2028-03-10')).toMatchObject({ from: '2028-02-01', to: '2028-02-29' });
  });
  it('the past year is 365 days ending today, which the database accepts', () => {
    const s = spanOf('past_year', '2026-12-08')!;
    expect(s.from).toBe('2025-12-09'); expect(s.to).toBe('2026-12-08');
  });
  it('finds the last anniversary only once a whole year has passed', () => {
    expect(lastAnniversary('2026-03-14', '2026-12-08')).toBeNull();
    expect(lastAnniversary('2025-03-14', '2026-12-08')).toBe('2026-03-14');
    expect(lastAnniversary('2025-12-20', '2026-12-08')).toBeNull();
    expect(lastAnniversary('2024-12-20', '2026-12-08')).toBe('2025-12-20');
    expect(lastAnniversary(null, '2026-12-08')).toBeNull();
    expect(lastAnniversary('2024-02-29', '2026-03-01')).toBe('2026-02-28');
  });
  it('our year is the twelve months before the last anniversary', () => {
    expect(spanOf('our_year', '2026-12-08', '2024-12-20')).toMatchObject({ from: '2024-12-20', to: '2025-12-19' });
    expect(spanOf('our_year', '2026-12-08', '2026-03-14')).toBeNull();
  });
  it('offers Our year only when it applies', () => {
    expect(periods('2026-12-08', '2026-03-14').map((p) => p.value)).toEqual(['this_month', 'last_month', 'past_year']);
    expect(periods('2026-12-08', '2024-12-20').map((p) => p.value)).toContain('our_year');
  });
});

describe('recap lines', () => {
  it('says only what happened, in plain words', () => {
    expect(lines({ ...zero, memories: 1, photos: 5, bucket_done: 2, messages: 340, days_talked: 18 }).map((l) => `${l.n} ${l.text}`)).toEqual([
      '1 memory kept', '5 photos', '2 things ticked off your bucket list', '340 messages across 18 days',
    ]);
  });
  it('uses the singular', () => { expect(lines({ ...zero, bucket_done: 1, places_visited: 1, messages: 1, days_talked: 1 }).map((l) => l.text)).toEqual(['thing ticked off your bucket list', 'place you went', 'message across 1 day']); });
  it('knows a quiet stretch', () => { expect(isQuiet(zero)).toBe(true); expect(isQuiet({ ...zero, milestones: 1 })).toBe(false); });
});
