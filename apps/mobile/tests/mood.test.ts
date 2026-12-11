import { describe, expect, it } from 'vitest';
import { MOODS, MOOD_KEYS, NOTE_MAX, addDays, byDay, editable, flagsFor, isMood, isShare, lastDays, moodLabel, noteProblem, shareChoices, shareOf, shareSummary, summarise } from '../features/mood/state';
import { targetFor } from '../features/notifications/route';
import { readPrefs } from '../features/notifications/prefs';

describe('the feelings on offer', () => {
  it('are the eight the database accepts, in a fixed order', () => {
    expect(MOOD_KEYS).toEqual(['joyful', 'loved', 'calm', 'okay', 'tired', 'stressed', 'low', 'overwhelmed']);
    expect(MOODS.map((m) => m.key)).toEqual([...MOOD_KEYS]);
  });
  it('each has a name and a line, and nothing is a score', () => {
    for (const m of MOODS) { expect(m.label.length).toBeGreaterThan(2); expect(m.line.endsWith('.')).toBe(true); }
    expect(isMood('calm')).toBe(true);
    expect(isMood('sparkly')).toBe(false);
    expect(moodLabel('overwhelmed')).toBe('Overwhelmed');
    expect(moodLabel('???')).toBe('Something else');
  });
});

describe('a note', () => {
  it('is optional and limited to the database limit', () => {
    expect(NOTE_MAX).toBe(500);
    expect(noteProblem('')).toBeNull();
    expect(noteProblem('x'.repeat(500))).toBeNull();
    expect(noteProblem('x'.repeat(502))).toMatch(/2 characters too long/);
  });
});

describe('sharing', () => {
  it('turns the choice into the two switches the database stores', () => {
    expect(flagsFor('private', 'hello')).toEqual({ share_mood: false, share_note: false });
    expect(flagsFor('mood', 'hello')).toEqual({ share_mood: true, share_note: false });
    expect(flagsFor('mood_and_note', 'hello')).toEqual({ share_mood: true, share_note: true });
  });
  it('cannot share a note that is not there', () => {
    expect(flagsFor('mood_and_note', '')).toEqual({ share_mood: true, share_note: false });
    expect(flagsFor('mood_and_note', '   ')).toEqual({ share_mood: true, share_note: false });
  });
  it('reads the switches back into the choice', () => {
    expect(shareOf({ share_mood: false, share_note: false })).toBe('private');
    expect(shareOf({ share_mood: true, share_note: false })).toBe('mood');
    expect(shareOf({ share_mood: true, share_note: true })).toBe('mood_and_note');
    expect(isShare('mood')).toBe(true);
    expect(isShare('everything')).toBe(false);
  });
  it('says plainly who sees what', () => {
    expect(shareSummary('private', 'Ada')).toBe('Only you can see this.');
    expect(shareSummary('mood', 'Ada')).toBe('Ada can see the feeling, not your note.');
    expect(shareChoices('Ada').map((c) => c.value)).toEqual(['private', 'mood', 'mood_and_note']);
  });
});

describe('days', () => {
  it('counts back across months and years', () => {
    expect(addDays('2026-12-01', -1)).toBe('2026-11-30');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
    expect(lastDays('2026-12-02', 3)).toEqual(['2026-11-30', '2026-12-01', '2026-12-02']);
  });
  it('pairs each day with its check-in, or nothing', () => {
    const rows = [{ entry_on: '2026-12-01', mood_key: 'calm' }];
    expect(byDay(rows, ['2026-11-30', '2026-12-01'])).toEqual([null, rows[0]]);
  });
  it('lets today and yesterday be changed, like the database does', () => {
    expect(editable('2026-12-02', '2026-12-02')).toBe(true);
    expect(editable('2026-12-01', '2026-12-02')).toBe(true);
    expect(editable('2026-11-30', '2026-12-02')).toBe(false);
  });
});

describe('the summary', () => {
  const today = '2026-12-02';
  const r = (entry_on: string, mood_key: 'calm' | 'low' | 'stressed' | 'joyful') => ({ entry_on, mood_key });
  it('says nothing when there is nothing to say', () => {
    expect(summarise([], today, 'You').lines).toEqual([]);
  });
  it('counts days and names what came up most, without scoring anything', () => {
    const s = summarise([r('2026-12-02', 'calm'), r('2026-12-01', 'calm'), r('2026-11-30', 'joyful')], today, 'You');
    expect(s.lines).toEqual(['You checked in on 3 of the last 30 days.', 'Calm came up most, 2 days.']);
    expect(s.top).toBe('calm');
    expect(s.lines.join(' ')).not.toMatch(/streak|score|average|mood score/i);
  });
  it('names ties instead of picking one', () => {
    const s = summarise([r('2026-12-02', 'calm'), r('2026-12-01', 'joyful')], today, 'You');
    expect(s.lines[1]).toBe('Joyful and Calm came up most, 1 day each.');
  });
  it('describes a partner’s days as shared, not checked in', () => {
    expect(summarise([r('2026-12-02', 'calm')], today, 'Ada').lines[0]).toBe('Ada shared in on 1 of the last 30 days.');
  });
  it('ignores days outside the last thirty', () => {
    expect(summarise([r('2026-10-01', 'calm')], today, 'You').days).toBe(0);
  });
  it('notices a heavy week only after four heavy days in the last seven', () => {
    const heavy = (n: number) => Array.from({ length: n }, (_, i) => r(addDays(today, -i), 'low'));
    expect(summarise(heavy(3), today, 'You').heavyWeek).toBe(false);
    expect(summarise(heavy(4), today, 'You').heavyWeek).toBe(true);
    expect(summarise([...heavy(3), r('2026-11-20', 'stressed'), r('2026-11-19', 'stressed')], today, 'You').heavyWeek).toBe(false);
  });
});

describe('a notification about it', () => {
  it('opens the mood screen and nothing more', () => {
    expect(targetFor({ t: 'mood' })).toEqual({ pathname: '/mood' });
    expect(targetFor({ t: 'mood', id: 'x' })).toEqual({ pathname: '/mood' });
  });
  it('is switched off with the other activity notifications', () => {
    expect(readPrefs({ activity: false }).activity).toBe(false);
  });
});
