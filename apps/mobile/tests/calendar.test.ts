import { describe, expect, it } from 'vitest';
import type { CalendarEventRow } from '@klin/types';
import {
  addDays, agenda, answerOf, busyDays, canAnswer, canChangeVisibility, canDeleteEvent, canEditEvent, countdown, dayHeading, diffDays, eventProblem,
  groupByDay, gridRange, monthGrid, nextUp, occurrencesIn, onDay, timeBlock, timeLabel, tripDays, toDate, toTime, todayIso, weekday, whenLabel, zoneNote, type EventInput,
} from '../features/calendar/schedule';

let n = 0;
const ev = (over: Partial<CalendarEventRow> = {}): CalendarEventRow => ({
  id: `e${++n}`, relationship_id: 'r', author_id: 'me', visibility: 'shared', kind: 'other', title: `Event ${n}`, description: null, location: null,
  all_day: true, starts_on: '2026-12-05', ends_on: '2026-12-05', start_time: null, end_time: null, timezone: 'Africa/Lagos', recurrence: null, remind_before_minutes: null,
  created_at: '2026-11-01T00:00:00Z', updated_at: '2026-11-01T00:00:00Z', event_responses: [], ...over,
});
const timed = (start: string, end: string | null = null, over: Partial<CalendarEventRow> = {}) => ev({ all_day: false, start_time: `${start}:00`, end_time: end ? `${end}:00` : null, ...over });
const days = (occs: { on: string }[]) => occs.map((o) => o.on);

describe('dates', () => {
  it('does day arithmetic across months, years and leap days', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
    expect(diffDays('2026-12-25', '2026-11-25')).toBe(30);
  });
  it('starts the week on Monday', () => {
    expect(weekday('2026-11-23')).toBe(0);       // Monday
    expect(weekday('2026-11-29')).toBe(6);       // Sunday
  });
  it('reads today from the phone’s own calendar', () => expect(todayIso(new Date(2026, 10, 25, 23, 59))).toBe('2026-11-25'));
});

describe('typed dates', () => {
  it('accepts real dates, in the past or the future', () => {
    expect(toDate('5', '12', '2026')).toBe('2026-12-05');
    expect(toDate('29', '2', '2028')).toBe('2028-02-29');
    expect(toDate('14', '2', '1996')).toBe('1996-02-14');
  });
  it('rejects dates that do not exist', () => {
    expect(toDate('31', '2', '2026')).toBeNull();
    expect(toDate('29', '2', '2027')).toBeNull();
    expect(toDate('0', '1', '2026')).toBeNull();
    expect(toDate('1', '13', '2026')).toBeNull();
    expect(toDate('1', '1', '1850')).toBeNull();
    expect(toDate('', '1', '2026')).toBeNull();
    expect(toDate('1', '1', '26')).toBeNull();
  });
});

describe('one-off events', () => {
  it('appear only when the range touches them', () => {
    const e = ev();
    expect(days(occurrencesIn(e, '2026-12-01', '2026-12-31'))).toEqual(['2026-12-05']);
    expect(occurrencesIn(e, '2026-12-06', '2026-12-31')).toEqual([]);
    expect(occurrencesIn(e, '2026-11-01', '2026-12-04')).toEqual([]);
    expect(occurrencesIn(e, '2026-12-05', '2026-12-05')).toHaveLength(1);
  });
  it('appear for a range that starts in the middle of a trip', () => {
    const trip = ev({ starts_on: '2026-12-20', ends_on: '2026-12-27' });
    expect(days(occurrencesIn(trip, '2026-12-24', '2026-12-31'))).toEqual(['2026-12-20']);
  });
  it('return nothing for a backwards range', () => expect(occurrencesIn(ev(), '2026-12-31', '2026-12-01')).toEqual([]));
});

describe('repeats', () => {
  it('weekly lands on the same weekday and never before it began', () => {
    const e = ev({ starts_on: '2026-11-04', ends_on: '2026-11-04', recurrence: 'weekly' });
    expect(days(occurrencesIn(e, '2026-11-01', '2026-11-30'))).toEqual(['2026-11-04', '2026-11-11', '2026-11-18', '2026-11-25']);
    expect(days(occurrencesIn(e, '2026-11-20', '2026-12-10'))).toEqual(['2026-11-25', '2026-12-02', '2026-12-09']);
    expect(occurrencesIn(e, '2026-10-01', '2026-11-03')).toEqual([]);
  });
  it('monthly keeps the day, and uses the last day of a shorter month', () => {
    const e = ev({ starts_on: '2027-01-31', ends_on: '2027-01-31', recurrence: 'monthly' });
    expect(days(occurrencesIn(e, '2027-01-01', '2027-05-31'))).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31']);
    expect(days(occurrencesIn(e, '2027-03-01', '2027-03-31'))).toEqual(['2027-03-31']);
  });
  it('monthly crosses the year', () => {
    const e = ev({ starts_on: '2026-11-15', ends_on: '2026-11-15', recurrence: 'monthly' });
    expect(days(occurrencesIn(e, '2026-12-01', '2027-02-28'))).toEqual(['2026-12-15', '2027-01-15', '2027-02-15']);
  });
  it('yearly lands on the same date every year, a 29 February on the 28th in other years', () => {
    const bday = ev({ starts_on: '1996-02-29', ends_on: '1996-02-29', recurrence: 'yearly' });
    expect(days(occurrencesIn(bday, '2027-01-01', '2028-12-31'))).toEqual(['2027-02-28', '2028-02-29']);
    const anniv = ev({ starts_on: '2022-02-14', ends_on: '2022-02-14', recurrence: 'yearly' });
    expect(days(occurrencesIn(anniv, '2026-02-01', '2026-02-28'))).toEqual(['2026-02-14']);
    expect(occurrencesIn(anniv, '2026-02-15', '2027-02-13')).toEqual([]);
  });
  it('does not show a yearly event before the year it started', () => {
    const e = ev({ starts_on: '2027-06-01', ends_on: '2027-06-01', recurrence: 'yearly' });
    expect(occurrencesIn(e, '2026-01-01', '2026-12-31')).toEqual([]);
    expect(days(occurrencesIn(e, '2027-01-01', '2028-12-31'))).toEqual(['2027-06-01', '2028-06-01']);
  });
});

describe('the agenda', () => {
  it('sorts by day, then all-day first, then time, then title', () => {
    const a = timed('19:00', null, { title: 'Dinner' }), b = ev({ title: 'Anniversary' }), c = timed('08:30', null, { title: 'Run' }), d = ev({ title: 'Zebra', starts_on: '2026-12-04', ends_on: '2026-12-04' });
    expect(agenda([a, b, c, d], '2026-12-01', '2026-12-31').map((o) => o.event.title)).toEqual(['Zebra', 'Anniversary', 'Run', 'Dinner']);
  });
  it('mixes repeats and one-offs', () => {
    const w = ev({ starts_on: '2026-12-01', ends_on: '2026-12-01', recurrence: 'weekly' });
    expect(agenda([w, ev()], '2026-12-01', '2026-12-10').map((o) => o.on)).toEqual(['2026-12-01', '2026-12-05', '2026-12-08']);
  });
  it('groups by the day each one starts', () => {
    const g = groupByDay(agenda([ev(), timed('10:00', null, { starts_on: '2026-12-05', ends_on: '2026-12-05' }), ev({ starts_on: '2026-12-06', ends_on: '2026-12-06' })], '2026-12-01', '2026-12-31'));
    expect(g.map((x) => [x.day, x.items.length])).toEqual([['2026-12-05', 2], ['2026-12-06', 1]]);
  });
  it('lists a trip that is under way under today', () => {
    const occs = agenda([ev({ starts_on: '2026-11-23', ends_on: '2026-11-27' }), ev({ starts_on: '2026-11-26', ends_on: '2026-11-26' })], '2026-11-25', '2026-12-31');
    expect(groupByDay(occs, '2026-11-25').map((x) => [x.day, x.items.length])).toEqual([['2026-11-25', 1], ['2026-11-26', 1]]);
  });
  it('lists a trip on each of its days when asked about one day', () => {
    const trip = ev({ starts_on: '2026-12-20', ends_on: '2026-12-22' });
    const occs = agenda([trip], '2026-12-01', '2026-12-31');
    expect(onDay(occs, '2026-12-21')).toHaveLength(1);
    expect(onDay(occs, '2026-12-23')).toHaveLength(0);
  });
  it('marks every day of a trip, but only inside the range asked for', () => {
    const occs = agenda([ev({ starts_on: '2026-12-30', ends_on: '2027-01-03' })], '2026-12-01', '2027-01-31');
    expect([...busyDays(occs, '2026-12-01', '2026-12-31')]).toEqual(['2026-12-30', '2026-12-31']);
    expect([...busyDays(occs, '2027-01-01', '2027-01-31')]).toEqual(['2027-01-01', '2027-01-02', '2027-01-03']);
  });
});

describe('what is next', () => {
  it('is today’s all-day event, all day', () => expect(nextUp([ev({ starts_on: '2026-11-25', ends_on: '2026-11-25' })], '2026-11-25', '23:00')?.on).toBe('2026-11-25'));
  it('skips a timed event that has already finished today', () => {
    const early = timed('09:00', '10:00', { starts_on: '2026-11-25', ends_on: '2026-11-25', title: 'Early' });
    const later = timed('19:00', null, { starts_on: '2026-11-25', ends_on: '2026-11-25', title: 'Later' });
    expect(nextUp([early, later], '2026-11-25', '12:00')?.event.title).toBe('Later');
    expect(nextUp([early, later], '2026-11-25', '09:30')?.event.title).toBe('Early');
  });
  it('keeps a trip that is under way', () => expect(nextUp([ev({ starts_on: '2026-11-23', ends_on: '2026-11-27' })], '2026-11-25', '12:00')?.event.starts_on).toBe('2026-11-23'));
  it('finds a birthday months away', () => {
    const b = ev({ starts_on: '1996-08-14', ends_on: '1996-08-14', recurrence: 'yearly', title: 'Birthday' });
    expect(nextUp([b], '2026-11-25', '12:00')?.on).toBe('2027-08-14');
  });
  it('is null with nothing coming', () => expect(nextUp([ev({ starts_on: '2026-01-01', ends_on: '2026-01-01' })], '2026-11-25', '12:00')).toBeNull());
});

describe('the month grid', () => {
  it('starts on a Monday and pads with the neighbouring months', () => {
    const g = monthGrid(2026, 11);
    expect(g).toHaveLength(6);
    expect(g[0]![0]).toEqual({ day: '2026-10-26', inMonth: false });
    expect(g[0]![6]).toEqual({ day: '2026-11-01', inMonth: true });
    expect(g[5]![0]).toEqual({ day: '2026-11-30', inMonth: true });
    expect(g.every((r) => r.length === 7)).toBe(true);
  });
  it('is four rows when a 28-day February starts on a Monday', () => expect(monthGrid(2027, 2)).toHaveLength(4));
  it('tells you what range to fetch', () => expect(gridRange(2026, 11)).toEqual({ from: '2026-10-26', to: '2026-12-06' }));
});

describe('words', () => {
  it('writes times the way people say them', () => {
    expect(timeLabel('19:30:00')).toBe('7:30pm');
    expect(timeLabel('09:00')).toBe('9am');
    expect(timeLabel('00:15')).toBe('12:15am');
    expect(timeLabel('12:00')).toBe('12pm');
  });
  it('says when, briefly', () => {
    const occ = (e: CalendarEventRow) => occurrencesIn(e, '2026-01-01', '2027-12-31')[0]!;
    expect(whenLabel(occ(ev()))).toBe('All day');
    expect(whenLabel(occ(ev({ starts_on: '2026-12-20', ends_on: '2026-12-27' })))).toBe('20 Dec to 27 Dec');
    expect(whenLabel(occ(timed('19:30')))).toBe('7:30pm');
    expect(whenLabel(occ(timed('19:30', '21:00')))).toBe('7:30pm to 9pm');
  });
  it('names days relative to today', () => {
    expect(dayHeading('2026-11-25', '2026-11-25')).toBe('Today');
    expect(dayHeading('2026-11-26', '2026-11-25')).toBe('Tomorrow');
    expect(dayHeading('2026-12-05', '2026-11-25')).toBe('Saturday 5 December');
    expect(dayHeading('2027-02-14', '2026-11-25')).toBe('Sunday 14 February 2027');
  });
  it('counts down', () => {
    expect(countdown('2026-11-25', '2026-11-25')).toBe('Today');
    expect(countdown('2026-11-26', '2026-11-25')).toBe('Tomorrow');
    expect(countdown('2026-11-30', '2026-11-25')).toBe('In 5 days');
    expect(countdown('2026-12-25', '2026-11-25')).toBe('In 4 weeks');
    expect(countdown('2027-03-25', '2026-11-25')).toBe('In 4 months');
  });
  it('warns when the event was set in another time zone', () => {
    expect(zoneNote(timed('19:00'), 'Africa/Lagos')).toBeNull();
    expect(zoneNote(timed('19:00', null, { timezone: 'America/New_York' }), 'Africa/Lagos')).toBe('New York time');
    expect(zoneNote(ev({ timezone: 'America/New_York' }), 'Africa/Lagos')).toBeNull();
  });
});

describe('who may do what', () => {
  const shared = ev(), mine = ev({ visibility: 'private' }), theirs = ev({ author_id: 'them' }), orphan = ev({ author_id: null });
  it('edits shared events, and private ones only if they are yours', () => {
    expect(canEditEvent(theirs, 'me')).toBe(true);
    expect(canEditEvent(mine, 'me')).toBe(true);
    expect(canEditEvent(ev({ author_id: 'them', visibility: 'private' }), 'me')).toBe(false);
  });
  it('deletes only your own, or an orphaned shared one', () => {
    expect(canDeleteEvent(shared, 'me')).toBe(true);
    expect(canDeleteEvent(theirs, 'me')).toBe(false);
    expect(canDeleteEvent(orphan, 'me')).toBe(true);
  });
  it('lets only the author change who can see it', () => {
    expect(canChangeVisibility(shared, 'me')).toBe(true);
    expect(canChangeVisibility(theirs, 'me')).toBe(false);
  });
  it('lets you answer a partner’s shared event, never your own or a private one', () => {
    expect(canAnswer(theirs, 'me')).toBe(true);
    expect(canAnswer(shared, 'me')).toBe(false);
    expect(canAnswer(mine, 'me')).toBe(false);
  });
  it('finds someone’s answer', () => {
    const e = ev({ event_responses: [{ user_id: 'them', status: 'maybe' }] });
    expect(answerOf(e, 'them')).toBe('maybe');
    expect(answerOf(e, 'me')).toBeNull();
    expect(answerOf(e, null)).toBeNull();
  });
});

describe('what can be saved', () => {
  const ok: EventInput = { title: 'Dinner', description: '', location: '', allDay: true, startsOn: '2026-12-05', endsOn: '2026-12-05', startTime: null, endTime: null, repeat: null };
  it('reads times as real times', () => {
    expect(toTime('19', '5')).toBe('19:05');
    expect(toTime('24', '00')).toBeNull();
    expect(toTime('9', '60')).toBeNull();
    expect(toTime('', '30')).toBeNull();
    expect(toTime('1a', '30')).toBeNull();
  });
  it('accepts a plain event', () => expect(eventProblem(ok)).toBeNull());
  it('needs a title', () => expect(eventProblem({ ...ok, title: '  ' })).toMatch(/title/));
  it('stays within the limits, counting characters', () => {
    expect(eventProblem({ ...ok, title: 'a'.repeat(121) })).toMatch(/title/);
    expect(eventProblem({ ...ok, title: '\u{1F497}'.repeat(120) })).toBeNull();
    expect(eventProblem({ ...ok, location: 'a'.repeat(121) })).toMatch(/place/);
    expect(eventProblem({ ...ok, description: 'a'.repeat(2001) })).toMatch(/notes/);
  });
  it('does not end before it starts, or run for more than 90 days', () => {
    expect(eventProblem({ ...ok, endsOn: '2026-12-04' })).toMatch(/end before/);
    expect(eventProblem({ ...ok, endsOn: '2027-03-05' })).toBeNull();      // exactly 90 days
    expect(eventProblem({ ...ok, endsOn: '2027-03-06' })).toMatch(/90 days/);
  });
  it('needs a start time when it is timed, on a single day, and an end that follows it', () => {
    expect(eventProblem({ ...ok, allDay: false })).toMatch(/time it starts/);
    expect(eventProblem({ ...ok, allDay: false, startTime: '19:00', endsOn: '2026-12-06' })).toMatch(/one day/);
    expect(eventProblem({ ...ok, allDay: false, startTime: '19:00', endTime: '18:00' })).toMatch(/cannot end before/);
    expect(eventProblem({ ...ok, allDay: false, startTime: '19:00', endTime: '21:00' })).toBeNull();
    expect(eventProblem({ ...ok, allDay: false, startTime: '19:00' })).toBeNull();
  });
  it('lets only one-day events repeat', () => {
    expect(eventProblem({ ...ok, repeat: 'yearly' })).toBeNull();
    expect(eventProblem({ ...ok, repeat: 'weekly', endsOn: '2026-12-07' })).toMatch(/repeat/);
  });
});

describe('trip days and time blocks', () => {
  const trip = ev({ all_day: true, starts_on: '2026-12-21', ends_on: '2026-12-23', start_time: null, end_time: null });
  const dinner = ev({ all_day: false, starts_on: '2026-12-05', ends_on: '2026-12-05', start_time: '19:30:00', end_time: '22:00:00' });
  it('marks every day of a multi-day event, clipped to the range', () => {
    const occs = agenda([trip, dinner], '2026-12-01', '2026-12-22');
    expect([...tripDays(occs, '2026-12-01', '2026-12-22')]).toEqual(['2026-12-21', '2026-12-22']);
  });
  it('ignores single-day events', () => {
    expect(tripDays(agenda([dinner], '2026-12-01', '2026-12-31'), '2026-12-01', '2026-12-31').size).toBe(0);
  });
  it('splits a time into its number and am or pm', () => {
    const [o] = agenda([dinner], '2026-12-01', '2026-12-31');
    expect(timeBlock(o!)).toEqual({ big: '7:30', small: 'pm' });
  });
  it('says "All day" or the number of days for all-day events', () => {
    const one = ev({ all_day: true, starts_on: '2026-12-05', ends_on: '2026-12-05', start_time: null, end_time: null });
    expect(timeBlock(agenda([one], '2026-12-01', '2026-12-31')[0]!)).toEqual({ big: 'All', small: 'day' });
    expect(timeBlock(agenda([trip], '2026-12-01', '2026-12-31')[0]!)).toEqual({ big: '3', small: 'days' });
  });
});
