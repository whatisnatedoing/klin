import { describe, expect, it } from 'vitest';
import { dueReminders, fireAtFor, localDate, localToUtc, occurrenceDates, reminderWords, whenWords, type ReminderEvent } from '../../../supabase/functions/_shared/reminders.ts';

let n = 0;
const ev = (over: Partial<ReminderEvent> = {}): ReminderEvent => ({
  id: `e${++n}`, relationship_id: 'r', author_id: 'a', visibility: 'shared', title: 'Dinner at Nkoyo', all_day: false, starts_on: '2026-12-05', ends_on: '2026-12-05',
  start_time: '19:30:00', timezone: 'Africa/Lagos', recurrence: null, remind_before_minutes: 60, created_at: '2026-11-01T00:00:00Z', updated_at: '2026-11-01T00:00:00Z',
  recipients: ['a', 'b'], ...over,
});
const at = (s: string) => new Date(s);

describe('zones', () => {
  it('turns a wall clock into an instant', () => {
    expect(localToUtc('2026-12-05', '19:30', 'Africa/Lagos').toISOString()).toBe('2026-12-05T18:30:00.000Z');   // UTC+1, no clock changes
    expect(localToUtc('2026-12-05', '19:30', 'UTC').toISOString()).toBe('2026-12-05T19:30:00.000Z');
    expect(localToUtc('2026-12-05', '19:30', 'America/New_York').toISOString()).toBe('2026-12-06T00:30:00.000Z');
    expect(localToUtc('2026-07-05', '19:30', 'Europe/London').toISOString()).toBe('2026-07-05T18:30:00.000Z');   // summer time
    expect(localToUtc('2026-12-05', '19:30', 'Asia/Kolkata').toISOString()).toBe('2026-12-05T14:00:00.000Z');    // half hour zone
  });
  it('lands on the right side of a clock change', () => {
    expect(localToUtc('2026-03-29', '12:00', 'Europe/London').toISOString()).toBe('2026-03-29T11:00:00.000Z');   // the day the clocks went forward
    expect(localToUtc('2026-03-28', '12:00', 'Europe/London').toISOString()).toBe('2026-03-28T12:00:00.000Z');
  });
  it('says what day it is somewhere', () => {
    expect(localDate(at('2026-12-05T23:30:00Z'), 'Africa/Lagos')).toBe('2026-12-06');
    expect(localDate(at('2026-12-05T23:30:00Z'), 'America/New_York')).toBe('2026-12-05');
  });
});

describe('occurrences', () => {
  it('a single event appears once, if in range', () => {
    expect(occurrenceDates(ev(), '2026-12-01', '2026-12-10')).toEqual(['2026-12-05']);
    expect(occurrenceDates(ev(), '2026-12-06', '2026-12-10')).toEqual([]);
  });
  it('weekly, monthly and yearly repeats, with short months', () => {
    expect(occurrenceDates(ev({ recurrence: 'weekly' }), '2026-12-10', '2026-12-31')).toEqual(['2026-12-12', '2026-12-19', '2026-12-26']);
    expect(occurrenceDates(ev({ recurrence: 'monthly', starts_on: '2026-01-31' }), '2026-02-20', '2026-04-05')).toEqual(['2026-02-28', '2026-03-31']);
    expect(occurrenceDates(ev({ recurrence: 'yearly', starts_on: '2024-02-29' }), '2027-02-01', '2027-03-05')).toEqual(['2027-02-28']);
    expect(occurrenceDates(ev({ recurrence: 'yearly', starts_on: '2024-02-29' }), '2028-02-01', '2028-03-05')).toEqual(['2028-02-29']);
  });
  it('a repeat never appears before it starts', () => {
    expect(occurrenceDates(ev({ recurrence: 'weekly', starts_on: '2026-12-20' }), '2026-12-01', '2026-12-31')).toEqual(['2026-12-20', '2026-12-27']);
  });
});

describe('when a reminder is due', () => {
  it('a timed event: the start minus the minutes, in its own zone', () => {
    expect(fireAtFor(ev(), '2026-12-05')!.toISOString()).toBe('2026-12-05T17:30:00.000Z');
    expect(fireAtFor(ev({ remind_before_minutes: 0 }), '2026-12-05')!.toISOString()).toBe('2026-12-05T18:30:00.000Z');
    expect(fireAtFor(ev({ remind_before_minutes: 1440 }), '2026-12-05')!.toISOString()).toBe('2026-12-04T18:30:00.000Z');
  });
  it('an all-day event: 09:00 local, whole days before', () => {
    const allDay = (m: number) => ev({ all_day: true, start_time: null, remind_before_minutes: m });
    expect(fireAtFor(allDay(0), '2026-12-05')!.toISOString()).toBe('2026-12-05T08:00:00.000Z');
    expect(fireAtFor(allDay(1440), '2026-12-05')!.toISOString()).toBe('2026-12-04T08:00:00.000Z');
    expect(fireAtFor(allDay(10080), '2026-12-05')!.toISOString()).toBe('2026-11-28T08:00:00.000Z');
  });
  it('nothing without a reminder choice', () => {
    expect(dueReminders([ev({ remind_before_minutes: null })], at('2026-12-05T17:31:00Z'))).toEqual([]);
  });
  it('is due from its moment until the grace period ends, and not before', () => {
    const e = ev();
    expect(dueReminders([e], at('2026-12-05T17:29:59Z'))).toHaveLength(0);
    expect(dueReminders([e], at('2026-12-05T17:30:00Z'))).toHaveLength(1);
    expect(dueReminders([e], at('2026-12-05T19:29:00Z'))).toHaveLength(1);
    expect(dueReminders([e], at('2026-12-05T19:31:00Z'))).toHaveLength(0);
  });
  it('has a key that is the same on every run, so it can only be queued once', () => {
    const a = dueReminders([ev({ id: 'x' })], at('2026-12-05T17:31:00Z'))[0]!;
    const b = dueReminders([ev({ id: 'x' })], at('2026-12-05T17:40:00Z'))[0]!;
    expect(a.key).toBe('rem:x:2026-12-05:60');
    expect(b.key).toBe(a.key);
  });
  it('a repeating event is due on each occurrence, with its own key', () => {
    const e = ev({ id: 'w', recurrence: 'weekly', starts_on: '2026-11-07' });
    const keys = [...['2026-12-05T17:31:00Z', '2026-12-12T17:31:00Z']].map((t) => dueReminders([e], at(t))[0]?.key);
    expect(keys).toEqual(['rem:w:2026-12-05:60', 'rem:w:2026-12-12:60']);
  });
  it('a reminder for a day-before all-day event is due the day before', () => {
    const e = ev({ all_day: true, start_time: null, remind_before_minutes: 1440 });
    expect(dueReminders([e], at('2026-12-04T08:05:00Z'))).toHaveLength(1);
    expect(dueReminders([e], at('2026-12-05T08:05:00Z'))).toHaveLength(0);
  });
  it('skips a reminder whose moment came before the event was made or changed', () => {
    const lateMade = ev({ created_at: '2026-12-05T17:45:00Z', updated_at: '2026-12-05T17:45:00Z' });
    expect(dueReminders([lateMade], at('2026-12-05T18:00:00Z'))).toHaveLength(0);
    const edited = ev({ updated_at: '2026-12-05T17:40:00Z' });
    expect(dueReminders([edited], at('2026-12-05T17:50:00Z'))).toHaveLength(0);
    expect(dueReminders([ev({ updated_at: '2026-12-05T17:00:00Z' })], at('2026-12-05T17:50:00Z'))).toHaveLength(1);
  });
  it('follows the event zone, not the server', () => {
    const e = ev({ timezone: 'America/New_York' });     // 19:30 there is 00:30 UTC next day; an hour earlier is 23:30 UTC
    expect(dueReminders([e], at('2026-12-05T23:31:00Z'))).toHaveLength(1);
    expect(dueReminders([e], at('2026-12-05T17:31:00Z'))).toHaveLength(0);
  });
});

describe('words', () => {
  it('say nothing about the event unless preview is on', () => {
    const w = reminderWords(ev(), false);
    expect(JSON.stringify(w)).not.toContain('Nkoyo');
    expect(w.title).toBe('Coming up');
    expect(reminderWords(ev(), true)).toEqual({ title: 'Dinner at Nkoyo', body: 'In an hour' });
  });
  it('describe the moment plainly', () => {
    const timed = (m: number) => whenWords(ev({ remind_before_minutes: m }));
    expect([0, 15, 30, 60, 120, 1440, 2880, 10080].map(timed)).toEqual(
      ['Starting now', 'In 15 minutes', 'In 30 minutes', 'In an hour', 'In 2 hours', 'Tomorrow at 19:30', 'In 2 days at 19:30', 'In a week at 19:30']);
    const day = (m: number) => whenWords(ev({ all_day: true, start_time: null, remind_before_minutes: m }));
    expect([0, 1440, 2880, 10080].map(day)).toEqual(['Today', 'Tomorrow', 'In 2 days', 'In a week']);
  });
});
