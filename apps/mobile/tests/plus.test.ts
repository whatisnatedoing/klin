import { describe, expect, it } from 'vitest';
import { canSell, comparison, dateWords, headline, nearlyFull, sizeWords, storageLine, usedFraction, type MyPlan, type PlanLimits } from '../features/plus/state';

const plan = (o: Partial<MyPlan> = {}): MyPlan => ({ plan: 'free', plus_until: null, covered_by: null, memory_used_bytes: 0, memory_limit_bytes: 1073741824, albums_used: 0, albums_max: 5, recap_days_max: 62, ...o });
const free: PlanLimits = { plan: 'free', memory_storage_mb: 1024, albums_max: 5, recap_days_max: 62, ai_messages_per_day: 10 };
const plus: PlanLimits = { plan: 'plus', memory_storage_mb: 25600, albums_max: 20, recap_days_max: 366, ai_messages_per_day: 100 };

describe('Plus words', () => {
  it('writes sizes plainly', () => {
    expect(sizeWords(0)).toBe('0 MB'); expect(sizeWords(412 * 1048576)).toBe('412 MB');
    expect(sizeWords(1073741824)).toBe('1 GB'); expect(sizeWords(1.5 * 1073741824)).toBe('1.5 GB'); expect(sizeWords(25 * 1073741824)).toBe('25 GB');
  });
  it('says how much room is used and when to nudge', () => {
    expect(storageLine(plan({ memory_used_bytes: 412 * 1048576 }))).toBe('412 MB of 1 GB used');
    expect(usedFraction(512, 1024)).toBe(0.5); expect(usedFraction(5, 0)).toBe(1); expect(usedFraction(2000, 1000)).toBe(1);
    expect(nearlyFull(plan({ memory_used_bytes: 900 * 1048576 }))).toBe(true);
    expect(nearlyFull(plan({ memory_used_bytes: 100 * 1048576 }))).toBe(false);
  });
  it('writes dates the same everywhere', () => { expect(dateWords('2027-01-08T10:00:00Z')).toBe('8 Jan 2027'); });
  it('says who has Plus', () => {
    expect(headline(plan(), 'Ada').title).toBe('You are on Free');
    expect(headline(plan({ plan: 'plus', covered_by: 'you', plus_until: '2027-01-08T10:00:00Z' }), 'Ada').body).toBe('It covers both of you until 8 Jan 2027.');
    expect(headline(plan({ plan: 'plus', covered_by: 'partner', plus_until: '2027-01-08T10:00:00Z' }), 'Ada').body).toBe('Ada has Plus until 8 Jan 2027, and it covers both of you.');
  });
  it('builds the comparison from the limits the server holds', () => {
    expect(comparison(free, plus)).toEqual([
      { what: 'Memory storage', free: '1 GB', plus: '25 GB' },
      { what: 'Albums', free: '5', plus: '20' },
      { what: 'Recaps', free: 'Up to 2 months', plus: 'Up to a year' },
    ]);
  });
  it('sells only in a real build with a store key', () => {
    expect(canSell({ ios: 'appl_abcdefghijk', android: '' }, 'ios', false)).toBe(true);
    expect(canSell({ ios: 'appl_abcdefghijk', android: '' }, 'android', false)).toBe(false);
    expect(canSell({ ios: 'appl_abcdefghijk', android: 'goog_abcdefghijk' }, 'ios', true)).toBe(false);
    expect(canSell({ ios: '', android: '' }, 'ios', false)).toBe(false);
  });
});
