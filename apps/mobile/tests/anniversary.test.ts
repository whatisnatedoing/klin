import { describe, expect, it } from 'vitest';
import { anniversaryLine, anniversaryOf, ordinal, showOnHome, yearProgress, yearsWords } from '../features/anniversary/state';

describe('anniversary', () => {
  it('finds the next one and how far off it is', () => {
    expect(anniversaryOf('2023-02-14', '2026-12-10')).toMatchObject({ next: '2027-02-14', inDays: 66, years: 4, isToday: false, latest: '2026-02-14' });
    expect(anniversaryOf('2023-12-20', '2026-12-10')).toMatchObject({ next: '2026-12-20', inDays: 10, years: 3, latest: '2025-12-20' });
  });
  it('knows the day itself', () => {
    expect(anniversaryOf('2023-12-10', '2026-12-10')).toMatchObject({ next: '2026-12-10', inDays: 0, years: 3, isToday: true, latest: '2026-12-10' });
  });
  it('the first one is a year after you started, however early in the year you are', () => {
    expect(anniversaryOf('2026-03-14', '2026-12-10')).toMatchObject({ next: '2027-03-14', years: 1, latest: null });
    expect(anniversaryOf('2026-12-10', '2026-12-10')).toMatchObject({ next: '2027-12-10', years: 1, isToday: false });
    expect(anniversaryOf('2025-12-12', '2026-12-10')).toMatchObject({ next: '2026-12-12', years: 1, inDays: 2 });
  });
  it('keeps a leap-day anniversary on 28 February in other years', () => {
    expect(anniversaryOf('2024-02-29', '2026-12-10')).toMatchObject({ next: '2027-02-28', years: 3 });
    expect(anniversaryOf('2024-02-29', '2027-12-10')).toMatchObject({ next: '2028-02-29', years: 4 });
  });
  it('has nothing for no date or a date in the future', () => {
    expect(anniversaryOf(null, '2026-12-10')).toBeNull();
    expect(anniversaryOf('2027-01-01', '2026-12-10')).toBeNull();
  });
  it('shows on Home in the last week and on the day', () => {
    expect(showOnHome(anniversaryOf('2023-12-17', '2026-12-10'))).toBe(true);
    expect(showOnHome(anniversaryOf('2023-12-18', '2026-12-10'))).toBe(false);
    expect(showOnHome(anniversaryOf('2023-12-10', '2026-12-10'))).toBe(true);
    expect(showOnHome(null)).toBe(false);
  });
  it('says it plainly', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 101, 111].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '101st', '111th']);
    expect(yearsWords(1)).toBe('One year together'); expect(yearsWords(3)).toBe('3 years together');
    expect(anniversaryLine(anniversaryOf('2023-12-10', '2026-12-10')!)).toEqual({ title: 'Happy anniversary', body: '3 years together' });
    expect(anniversaryLine(anniversaryOf('2023-12-11', '2026-12-10')!).title).toBe('Your 3rd anniversary is tomorrow');
    expect(anniversaryLine(anniversaryOf('2023-12-15', '2026-12-10')!).title).toBe('Your 3rd anniversary is in 5 days');
  });
});

import { grouped } from '../features/home/together';

describe('together card', () => {
  it('groups thousands', () => { expect([0, 5, 999, 1000, 1043, 12345].map(grouped)).toEqual(['0', '5', '999', '1,000', '1,043', '12,345']); });
  it('measures the way round to the next anniversary', () => {
    expect(yearProgress('2023-12-10', '2026-12-10')).toEqual({ done: 365, total: 365 });
    expect(yearProgress('2023-06-10', '2026-12-10')).toMatchObject({ done: 183, total: 365 });
    expect(yearProgress('2026-12-05', '2026-12-10')).toEqual({ done: 5, total: 365 });
    expect(yearProgress('2027-01-01', '2026-12-10')).toBeNull();
  });
});
