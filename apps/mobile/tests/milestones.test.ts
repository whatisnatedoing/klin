import { describe, expect, it } from 'vitest';
import { MILESTONE_KINDS, TOGETHER_ID, arrange, byYear, countdown, daysBetween, inYear, isDerived, kindLabel, milestoneProblem, nextDate, parseDate, repeatsByDefault, routeFor, shortDay, timelineDetail, withStart, withTogether, yearsLine, yearsOn, type Milestone, type TimelineRow } from '../features/milestones/state';

const today = '2026-12-05';
const ms = (o: Partial<Milestone>): Milestone => ({ id: 'm', author_id: null, kind: 'custom', title: 'A date', note: null, on_date: '2021-03-20', repeats_yearly: false, created_at: '2026-01-01T00:00:00Z', ...o });
const row = (o: Partial<TimelineRow>): TimelineRow => ({ kind: 'memory', ref_id: 'r', title: 't', detail: null, on_date: '2026-11-12', ...o });

describe('kinds', () => {
  it('has the nine kinds, each with a label', () => { expect(MILESTONE_KINDS).toHaveLength(9); expect(kindLabel('visit')).toBe('A visit'); expect(kindLabel('first_date')).toBe('First date'); expect(kindLabel('nonsense')).toBe('Something else'); });
  it('repeats anniversaries, birthdays and weddings by default, and nothing else', () => {
    expect(['anniversary', 'birthday', 'wedding'].every((k) => repeatsByDefault(k as never))).toBe(true);
    expect(['first_date', 'first_trip', 'engagement', 'achievement', 'custom'].some((k) => repeatsByDefault(k as never))).toBe(false);
  });
});

describe('milestoneProblem', () => {
  it('asks for a name', () => expect(milestoneProblem('  ', '')).toBe('Give it a name first.'));
  it('says how far over the limits are', () => {
    expect(milestoneProblem('x'.repeat(85), '')).toBe('The name is 5 characters too long. The limit is 80.');
    expect(milestoneProblem('ok', 'x'.repeat(310))).toBe('The note is 10 characters too long. The limit is 300.');
  });
  it('accepts a normal one', () => expect(milestoneProblem('The day we met', 'Rain.')).toBeNull());
});

describe('parseDate', () => {
  it('reads three boxes', () => expect(parseDate('20', '3', '2021')).toEqual({ ok: true, value: '2021-03-20' }));
  it('needs a real date', () => { expect(parseDate('31', '2', '2021').ok).toBe(false); expect(parseDate('', '', '').ok).toBe(false); });
  it('refuses a year too far back', () => expect(parseDate('1', '1', '1850').ok).toBe(false));
});

describe('dates', () => {
  it('counts whole days between dates, across a year end and a leap year', () => {
    expect(daysBetween('2026-12-05', '2026-12-05')).toBe(0);
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
    expect(daysBetween('2027-12-31', '2028-03-01')).toBe(61);
  });
  it('keeps 29 February on the 28th in years without one', () => { expect(inYear('2024-02-29', 2027)).toBe('2027-02-28'); expect(inYear('2024-02-29', 2028)).toBe('2028-02-29'); });
  it('finds the next time a repeating date falls, today included', () => {
    expect(nextDate(ms({ on_date: '2021-12-05', repeats_yearly: true }), today)).toBe('2026-12-05');
    expect(nextDate(ms({ on_date: '2021-03-20', repeats_yearly: true }), today)).toBe('2027-03-20');
    expect(nextDate(ms({ on_date: '2021-12-31', repeats_yearly: true }), today)).toBe('2026-12-31');
  });
  it('leaves a one-off on its own date, even when it is behind you', () => expect(nextDate(ms({ on_date: '2021-03-20' }), today)).toBe('2021-03-20'));
  it('counts the years from the first date', () => expect(yearsOn(ms({ on_date: '2021-03-20' }), '2027-03-20')).toBe(6));
});

describe('countdown', () => {
  it('says today and tomorrow in words', () => { expect(countdown(0)).toEqual({ big: 'Today', small: '' }); expect(countdown(1)).toEqual({ big: 'Tomorrow', small: '' }); });
  it('counts days under a hundred', () => expect(countdown(12)).toEqual({ big: '12', small: 'days to go' }));
  it('counts months after that', () => { expect(countdown(100)).toEqual({ big: '3', small: 'months to go' }); expect(countdown(320)).toEqual({ big: '11', small: 'months to go' }); });
  it('looks back kindly for one-offs that have passed', () => { expect(countdown(-1)).toEqual({ big: 'Yesterday', small: '' }); expect(countdown(-40)).toEqual({ big: '40', small: 'days ago' }); });
});

describe('yearsLine', () => {
  it('says how many years on', () => {
    expect(yearsLine(ms({ kind: 'anniversary', repeats_yearly: true }), '2027-03-20')).toBe('6 years on');
    expect(yearsLine(ms({ kind: 'anniversary', repeats_yearly: true, on_date: '2025-03-20' }), '2026-03-20')).toBe('One year on');
  });
  it('says turns for a birthday', () => expect(yearsLine(ms({ kind: 'birthday', repeats_yearly: true, on_date: '1996-12-20' }), '2026-12-20')).toBe('Turns 30'));
  it('says nothing for a one-off or the first time round', () => {
    expect(yearsLine(ms({}), '2027-03-20')).toBeNull();
    expect(yearsLine(ms({ repeats_yearly: true, on_date: '2026-12-20' }), '2026-12-20')).toBeNull();
  });
});

describe('arrange', () => {
  const list = [
    ms({ id: 'a', title: 'Far', on_date: '2021-06-01', repeats_yearly: true }), ms({ id: 'b', title: 'Near', on_date: '2021-12-10', repeats_yearly: true }),
    ms({ id: 'c', title: 'Once, ahead', on_date: '2027-01-01' }), ms({ id: 'd', title: 'Once, behind', on_date: '2026-11-01' }), ms({ id: 'e', title: 'Once, long ago', on_date: '2020-01-01' }),
  ];
  const r = arrange(list, today);
  it('puts what is coming nearest first', () => expect(r.upcoming.map((p) => p.m.id)).toEqual(['b', 'c', 'a']));
  it('keeps one-off dates that have gone, latest first', () => expect(r.past.map((p) => p.m.id)).toEqual(['d', 'e']));
  it('works out the days for each', () => expect(r.upcoming[0]?.days).toBe(5));
});

describe('withTogether', () => {
  it('adds the day you got together as an anniversary that repeats', () => {
    const r = withTogether([], '2021-03-20');
    expect(r).toHaveLength(1);
    expect(isDerived(r[0] as Milestone)).toBe(true);
    expect(r[0]).toMatchObject({ id: TOGETHER_ID, kind: 'anniversary', repeats_yearly: true, on_date: '2021-03-20' });
  });
  it('adds nothing when there is no date', () => { expect(withTogether([], null)).toEqual([]); expect(withTogether([], undefined)).toEqual([]); });
  it('does not repeat an anniversary you already added on the same day', () => expect(withTogether([ms({ kind: 'anniversary', on_date: '2021-03-20' })], '2021-03-20')).toHaveLength(1));
});

describe('timeline', () => {
  it('groups by year, newest first', () => {
    const g = byYear([row({ on_date: '2026-11-12' }), row({ on_date: '2026-03-01' }), row({ on_date: '2025-07-04' })]);
    expect(g.map((x) => [x.year, x.rows.length])).toEqual([['2026', 2], ['2025', 1]]);
  });
  it('puts the day you got together in its place once everything is loaded', () => {
    const r = withStart([row({ on_date: '2026-11-12' }), row({ on_date: '2019-01-01' })], '2021-03-20', true);
    expect(r.map((x) => x.on_date)).toEqual(['2026-11-12', '2021-03-20', '2019-01-01']);
    expect(r[1]).toMatchObject({ kind: 'together', title: 'We got together' });
  });
  it('waits for the last page, and for a date', () => {
    expect(withStart([row({})], '2021-03-20', false)).toHaveLength(1);
    expect(withStart([row({})], null, true)).toHaveLength(1);
  });
  it('does not add it when you already have a milestone that day', () => expect(withStart([row({ kind: 'milestone', on_date: '2021-03-20' })], '2021-03-20', true)).toHaveLength(1));
  it('describes each row in a few words', () => {
    expect(timelineDetail(row({ kind: 'milestone', detail: 'first_date' }))).toBe('First date');
    expect(timelineDetail(row({ kind: 'memory', detail: 'Lagos' }))).toBe('Lagos');
    expect(timelineDetail(row({ kind: 'memory' }))).toBe('Memory');
    expect(timelineDetail(row({ kind: 'bucket', detail: 'travel' }))).toBe('Done together');
  });
  it('sends each row to its own screen', () => {
    expect(routeFor(row({ kind: 'memory', ref_id: 'x' }))).toEqual({ pathname: '/memory/[id]', params: { id: 'x' } });
    expect(routeFor(row({ kind: 'milestone', ref_id: 'x' }))).toEqual({ pathname: '/milestones/edit', params: { id: 'x' } });
    expect(routeFor(row({ kind: 'together' }))).toEqual({ pathname: '/together-since' });
  });
  it('splits a date into a day and a short month', () => expect(shortDay('2026-11-02')).toEqual({ day: '2', month: 'Nov' }));
});
