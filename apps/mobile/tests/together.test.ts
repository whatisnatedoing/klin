import { describe, expect, it } from 'vitest';
import { breakdown, greeting, initial, longDate, sinceDate, togetherLabel } from '../features/home/together';

const on = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12);

describe('greeting', () => {
  it('follows the person\'s own clock', () => {
    expect(greeting(0)).toBe('Good morning');
    expect(greeting(11)).toBe('Good morning');
    expect(greeting(12)).toBe('Good afternoon');
    expect(greeting(16)).toBe('Good afternoon');
    expect(greeting(17)).toBe('Good evening');
    expect(greeting(23)).toBe('Good evening');
  });
});

describe('initial', () => {
  it('takes one capital letter', () => {
    expect(initial('nate')).toBe('N');
    expect(initial('  ada ')).toBe('A');
    expect(initial('élodie')).toBe('É');
  });
  it('copes with nothing to show', () => {
    expect(initial('')).toBe('');
    expect(initial(null)).toBe('');
    expect(initial(undefined)).toBe('');
  });
  it('does not split a character made of two code units', () => expect(Array.from(initial('😀 Sam')).length).toBe(1));
});

describe('time together', () => {
  it('counts whole years and months by calendar date', () => {
    expect(sinceDate('2022-02-14', on(2026, 11, 23))).toEqual({ years: 4, months: 9, days: 1743 });
    expect(sinceDate('2022-02-14', on(2026, 11, 13))).toEqual({ years: 4, months: 8, days: 1733 });   // not yet the 14th: one month fewer
    expect(sinceDate('2022-02-14', on(2026, 2, 14))).toEqual({ years: 4, months: 0, days: 1461 });   // the anniversary itself counts
  });
  it('handles the first days and the same day', () => {
    expect(sinceDate('2026-11-23', on(2026, 11, 23))).toEqual({ years: 0, months: 0, days: 0 });
    expect(sinceDate('2026-11-20', on(2026, 11, 23))).toEqual({ years: 0, months: 0, days: 3 });
  });
  it('refuses a date in the future', () => expect(sinceDate('2027-01-01', on(2026, 11, 23))).toBeNull());
  it('survives a leap day', () => expect(sinceDate('2024-02-29', on(2025, 2, 28))?.years).toBe(0));
  it('says it in plain words', () => {
    expect(togetherLabel({ years: 4, months: 9, days: 0 })).toBe('4 years, 9 months');
    expect(togetherLabel({ years: 1, months: 0, days: 0 })).toBe('1 year');
    expect(togetherLabel({ years: 1, months: 1, days: 0 })).toBe('1 year, 1 month');
    expect(togetherLabel({ years: 0, months: 3, days: 0 })).toBe('3 months');
    expect(togetherLabel({ years: 0, months: 0, days: 12 })).toBe('12 days');
    expect(togetherLabel({ years: 0, months: 0, days: 1 })).toBe('1 day');
    expect(togetherLabel({ years: 0, months: 0, days: 0 })).toBe('Day one');
  });
  it('writes the date out without the time zone moving it', () => expect(longDate('2022-02-14')).toBe('14 February 2022'));
});

describe('breakdown', () => {
  it('splits into years, months and the days left over', () => {
    expect(breakdown('2024-02-14', new Date(2026, 10, 26))).toEqual({ years: 2, months: 9, days: 12 });
    expect(breakdown('2024-02-14', new Date(2026, 10, 14))).toEqual({ years: 2, months: 9, days: 0 });
  });
  it('is zero days on the day itself', () => {
    expect(breakdown('2026-11-26', new Date(2026, 10, 26))).toEqual({ years: 0, months: 0, days: 0 });
  });
  it('waits for the day of the month before counting a month, same as the totals', () => {
    expect(breakdown('2026-01-31', new Date(2026, 3, 30))).toEqual({ years: 0, months: 2, days: 30 });   // 30 April: not yet the 31st, so the third month is not complete
  });
  it('is null for a date in the future', () => {
    expect(breakdown('2027-01-01', new Date(2026, 10, 26))).toBeNull();
  });
});
