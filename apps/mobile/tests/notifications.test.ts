import { describe, expect, it } from 'vitest';
import { PREF_KEYS, readPrefs, withPref } from '../features/notifications/prefs';
import { showsWhileOpen, targetFor } from '../features/notifications/route';
import { statusFrom } from '../features/notifications/status';
import { remindAllowed, remindChoices, remindLabel, remindValue } from '../features/calendar/schedule';

const ID = '8aa8d90b-0dcc-4f1d-8311-2428e68fa9f4';

describe('notification settings', () => {
  it('treats a switch that was never set as on, except showing the words', () => {
    expect(readPrefs({})).toEqual({ messages: true, reminders: true, activity: true, preview: false });
    expect(readPrefs(null)).toEqual({ messages: true, reminders: true, activity: true, preview: false });
    expect(readPrefs('nonsense')).toEqual({ messages: true, reminders: true, activity: true, preview: false });
  });
  it('reads what was saved', () => {
    expect(readPrefs({ messages: false, preview: true })).toEqual({ messages: false, reminders: true, activity: true, preview: true });
  });
  it('a value that is not true or false is ignored', () => {
    expect(readPrefs({ messages: 'no', preview: 'yes' })).toEqual({ messages: true, reminders: true, activity: true, preview: false });
  });
  it('changes one switch and keeps the others, and only known ones, so the database check always passes', () => {
    expect(withPref({ messages: false, shouting: true, reminders: 'x' }, 'preview', true)).toEqual({ messages: false, preview: true });
    expect(withPref(undefined, 'activity', false)).toEqual({ activity: false });
    for (const k of PREF_KEYS) expect(Object.keys(withPref({}, k, true))).toEqual([k]);
  });
});

describe('where a notification goes', () => {
  it('opens the chat for a message', () => expect(targetFor({ t: 'message' })).toEqual({ pathname: '/chat' }));
  it('opens an incoming call, and the history for a missed one', () => {
    expect(targetFor({ t: 'call', id: ID, k: 'video' })).toEqual({ pathname: '/call/[id]', params: { id: ID } });
    expect(targetFor({ t: 'call', id: ID })).toEqual({ pathname: '/calls' });
    expect(targetFor({ t: 'call', id: 'nope', k: 'audio' })).toBeNull();
    expect(showsWhileOpen({ t: 'call', id: ID, k: 'audio' })).toBe(false);
    expect(showsWhileOpen({ t: 'call', id: ID })).toBe(true);
    expect(targetFor({ t: 'anniversary' })).toEqual({ pathname: '/anniversary' });
    expect(showsWhileOpen({ t: 'anniversary' })).toBe(true);
  });
  it('opens little surprises for one that arrived or a reminder that is due', () => expect(targetFor({ t: 'surprise', id: ID })).toEqual({ pathname: '/surprises' }));
  it('opens the daily question for an answer', () => expect(targetFor({ t: 'question' })).toEqual({ pathname: '/daily' }));
  it('opens an event or a memory by id', () => {
    expect(targetFor({ t: 'event', id: ID })).toEqual({ pathname: '/event/[id]', params: { id: ID } });
    expect(targetFor({ t: 'memory', id: ID })).toEqual({ pathname: '/memory/[id]', params: { id: ID } });
  });
  it('opens nothing for anything it does not recognise', () => {
    for (const bad of [undefined, null, 'x', 7, {}, { t: 'event' }, { t: 'event', id: '../../account' }, { t: 'event', id: 5 }, { t: 'call', id: 5 }, { id: ID }]) expect(targetFor(bad)).toBeNull();
  });
  it('shows a banner while the app is open for everything but messages', () => {
    expect(showsWhileOpen({ t: 'message' })).toBe(false);
    expect(showsWhileOpen({ t: 'event', id: ID })).toBe(true);
    expect(showsWhileOpen(undefined)).toBe(true);
  });
});

describe('what this phone can do', () => {
  it('unavailable beats everything', () => expect(statusFrom({ block: 'expo_go', permission: 'granted', optedOut: false })).toEqual({ kind: 'unavailable', reason: 'expo_go' }));
  it('waits for the phone to answer', () => expect(statusFrom({ block: null, permission: null, optedOut: false })).toEqual({ kind: 'loading' }));
  it('follows the phone’s permission', () => {
    expect(statusFrom({ block: null, permission: 'undetermined', optedOut: false }).kind).toBe('undetermined');
    expect(statusFrom({ block: null, permission: 'denied', optedOut: false }).kind).toBe('denied');
    expect(statusFrom({ block: null, permission: 'denied', optedOut: true }).kind).toBe('denied');
  });
  it('is on only when allowed and not switched off in Klin', () => {
    expect(statusFrom({ block: null, permission: 'granted', optedOut: false }).kind).toBe('on');
    expect(statusFrom({ block: null, permission: 'granted', optedOut: true }).kind).toBe('off');
  });
});

describe('reminder choices on an event', () => {
  it('only offers what the database allows', () => {
    for (const allDay of [false, true]) for (const c of remindChoices(allDay, null)) if (c.value !== 'none') expect(remindAllowed(Number(c.value), allDay)).toBe(true);
  });
  it('all-day events are reminded by whole days only', () => {
    expect(remindChoices(true, null).map((c) => c.value)).toEqual(['none', '0', '1440', '2880', '10080']);
    expect(remindAllowed(60, true)).toBe(false);
    expect(remindValue(60, true)).toBeNull();          // switching an event to all-day drops an hour-based reminder
    expect(remindValue(1440, true)).toBe(1440);
  });
  it('timed events offer the common ones, and keep an older choice that is not usually offered', () => {
    expect(remindChoices(false, null).map((c) => c.value)).toEqual(['none', '0', '15', '60', '1440', '10080']);
    expect(remindChoices(false, 30).map((c) => c.value)).toEqual(['none', '0', '15', '30', '60', '1440', '10080']);
  });
  it('rejects a value that is not allowed at all', () => {
    expect(remindAllowed(45, false)).toBe(false);
    expect(remindAllowed(null, false)).toBe(false);
  });
  it('says each in plain words', () => {
    expect([null, 0, 15, 60, 120, 1440, 10080].map((m) => remindLabel(m, false))).toEqual(['No reminder', 'At the time', '15 minutes before', '1 hour before', '2 hours before', '1 day before', '1 week before']);
    expect([0, 1440, 2880, 10080].map((m) => remindLabel(m, true))).toEqual(['On the day, at 9:00', 'The day before, at 9:00', '2 days before, at 9:00', '1 week before, at 9:00']);
  });
});

import { QUIET_DEFAULT, quietLine, readQuiet, stepMinutes, timeLabel, withQuiet } from '../features/notifications/prefs';

describe('quiet hours', () => {
  it('are off until switched on, with 10pm to 7am as the starting times', () => {
    expect(readQuiet({})).toEqual({ on: false, from: QUIET_DEFAULT.from, to: QUIET_DEFAULT.to });
    expect(readQuiet(null)).toEqual({ on: false, from: 1320, to: 420 });
    expect(readQuiet({ quiet: 'yes', quiet_from: 'x' })).toEqual({ on: false, from: 1320, to: 420 });
  });
  it('reads saved times and ignores ones the database would refuse', () => {
    expect(readQuiet({ quiet: true, quiet_from: 600, quiet_to: 30 })).toEqual({ on: true, from: 600, to: 30 });
    expect(readQuiet({ quiet: true, quiet_from: 1440, quiet_to: -1 })).toEqual({ on: true, from: 1320, to: 420 });
    expect(readQuiet({ quiet_from: 1.5 }).from).toBe(1320);
  });
  it('saves the switch and both times together, and keeps the other switches', () => {
    expect(withQuiet({ messages: false }, { on: true })).toEqual({ messages: false, quiet: true, quiet_from: 1320, quiet_to: 420 });
    expect(withQuiet({ quiet: true, quiet_from: 1200, quiet_to: 400, shouting: 1 }, { to: 450 })).toEqual({ quiet: true, quiet_from: 1200, quiet_to: 450 });
  });
  it('keeps the quiet hours when another switch changes', () => {
    expect(withPref({ quiet: true, quiet_from: 1200, quiet_to: 400 }, 'preview', true)).toEqual({ quiet: true, quiet_from: 1200, quiet_to: 400, preview: true });
  });
  it('moves in half hours and wraps round the clock', () => {
    expect(stepMinutes(1320, 1)).toBe(1350);
    expect(stepMinutes(1410, 1)).toBe(0);
    expect(stepMinutes(0, -1)).toBe(1410);
  });
  it('shows times the way people say them', () => {
    expect(timeLabel(0)).toBe('12:00 am');
    expect(timeLabel(420)).toBe('7:00 am');
    expect(timeLabel(720)).toBe('12:00 pm');
    expect(timeLabel(1350)).toBe('10:30 pm');
  });
  it('says what it does', () => {
    expect(quietLine({ on: false, from: 1320, to: 420 })).toMatch(/Keep notifications back/);
    expect(quietLine({ on: true, from: 1320, to: 420 })).toBe('Held from 10:00 pm until 7:00 am. Calls still ring.');
    expect(quietLine({ on: true, from: 600, to: 600 })).toMatch(/nothing is held/);
  });
});
