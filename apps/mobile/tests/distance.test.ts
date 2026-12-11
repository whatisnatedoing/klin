import { describe, expect, it } from 'vitest';
import { clockIn, dayPart, hourIn, nextVisit, offsetLine, offsetMinutes, placeOf, theirDay, validZone } from '../features/distance/state';
import type { Milestone } from '../features/milestones/state';

// 2026-12-06 19:50 in Lagos (UTC+1) is 18:50 UTC, 13:50 in New York (UTC-5), 03:50 on the 7th in Auckland (UTC+13), 00:20 on the 7th in Kolkata (UTC+5:30).
const NOW = new Date('2026-12-06T18:50:00Z');
const LAGOS = 'Africa/Lagos', NY = 'America/New_York', AKL = 'Pacific/Auckland', KOL = 'Asia/Kolkata';

describe('time zones', () => {
  it('accepts real names and refuses the rest', () => {
    expect(validZone(LAGOS)).toBe(LAGOS);
    expect(validZone('Mars/Olympus')).toBeNull();
    expect(validZone('')).toBeNull();
    expect(validZone(null)).toBeNull();
  });
  it('writes the clock in each place', () => {
    expect(clockIn(NOW, LAGOS)).toBe('19:50');
    expect(clockIn(NOW, NY)).toBe('13:50');
    expect(clockIn(NOW, AKL)).toBe('07:50');
    expect(clockIn(NOW, KOL)).toBe('00:20');
  });
  it('says whether their day is today, tomorrow or yesterday there', () => {
    expect(theirDay(NOW, LAGOS, NY)).toBe('Today');
    expect(theirDay(NOW, LAGOS, KOL)).toBe('Tomorrow');
    expect(theirDay(NOW, NY, LAGOS)).toBe('Today');
    expect(theirDay(new Date('2026-12-06T23:30:00Z'), LAGOS, NY)).toBe('Yesterday');
    expect(theirDay(new Date('2026-12-06T23:30:00Z'), NY, AKL)).toBe('Tomorrow');
  });
  it('works out how far ahead or behind they are', () => {
    expect(offsetMinutes(NOW, LAGOS, NY)).toBe(-360);
    expect(offsetMinutes(NOW, NY, LAGOS)).toBe(360);
    expect(offsetMinutes(NOW, LAGOS, KOL)).toBe(270);
    expect(offsetMinutes(NOW, LAGOS, AKL)).toBe(720);
    expect(offsetMinutes(NOW, LAGOS, LAGOS)).toBe(0);
  });
  it('follows the clocks when they change', () => {
    // New York is UTC-4 in summer, so Lagos is five hours ahead of it in July.
    expect(offsetMinutes(new Date('2026-07-06T12:00:00Z'), NY, LAGOS)).toBe(300);
  });
  it('describes the gap in words', () => {
    expect(offsetLine(0)).toBe('The same time as you');
    expect(offsetLine(60)).toBe('1 hour ahead of you');
    expect(offsetLine(-360)).toBe('6 hours behind you');
    expect(offsetLine(270)).toBe('4 and a half hours ahead of you');
    expect(offsetLine(-30)).toBe('a half hour behind you');
    expect(offsetLine(345)).toBe('5h 45m ahead of you');
  });
  it('names the part of the day', () => {
    expect(dayPart(4)).toBe('Night'); expect(dayPart(5)).toBe('Morning'); expect(dayPart(11)).toBe('Morning');
    expect(dayPart(12)).toBe('Afternoon'); expect(dayPart(16)).toBe('Afternoon'); expect(dayPart(17)).toBe('Evening');
    expect(dayPart(21)).toBe('Evening'); expect(dayPart(22)).toBe('Night'); expect(dayPart(0)).toBe('Night');
    expect(dayPart(hourIn(NOW, AKL))).toBe('Morning');
  });
  it('names the place from the zone', () => {
    expect(placeOf('Africa/Lagos')).toBe('Lagos');
    expect(placeOf('America/Argentina/Buenos_Aires')).toBe('Buenos Aires');
    expect(placeOf('UTC')).toBe('UTC');
  });
});

describe('the next visit', () => {
  const m = (id: string, kind: Milestone['kind'], on: string): Milestone => ({ id, author_id: 'a', kind, title: id, note: null, on_date: on, repeats_yearly: false, created_at: '2026-01-01' });
  it('is the soonest visit still to come', () => {
    const v = nextVisit([m('later', 'visit', '2027-03-01'), m('sooner', 'visit', '2026-12-20'), m('past', 'visit', '2026-11-01'), m('bday', 'birthday', '2026-12-08')], '2026-12-06');
    expect(v?.m.id).toBe('sooner');
    expect(v?.days).toBe(14);
    expect(v?.big).toBe('14');
    expect(v?.small).toBe('days to go');
  });
  it('is today when it is today', () => expect(nextVisit([m('now', 'visit', '2026-12-06')], '2026-12-06')?.big).toBe('Today'));
  it('is nothing when none is planned', () => {
    expect(nextVisit([m('bday', 'birthday', '2026-12-08')], '2026-12-06')).toBeNull();
    expect(nextVisit([m('past', 'visit', '2026-11-01')], '2026-12-06')).toBeNull();
    expect(nextVisit([], '2026-12-06')).toBeNull();
  });
});
