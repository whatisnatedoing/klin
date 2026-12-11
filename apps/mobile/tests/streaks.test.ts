import { describe, expect, it } from 'vitest';
import { ACTIVITIES, bigUnit, bothAllows, cells, chatChip, graceLine, isActivity, isPaused, isSnapStyle, pauseFor, phaseOf, runLine, SNAP_STYLE, toggled, todayLine, turnLine, withBoth, type StreakStatus } from '../features/streaks/state';

const today = '2026-12-06';
const st = (o: Partial<StreakStatus>): StreakStatus => ({ mine: true, partner: true, counts: ['question'], grace_days: 1, paused_from: null, paused_until: null, current_run: 0, best_run: 0, counted_today: false, recent: [], needs_both: false, mine_today: null, partner_today: null, ...o });

describe('phase', () => {
  it('is off until you say yes', () => expect(phaseOf({ mine: false, partner: true })).toBe('off'));
  it('waits for your partner after you say yes', () => expect(phaseOf({ mine: true, partner: false })).toBe('waiting'));
  it('runs only when both have said yes', () => expect(phaseOf({ mine: true, partner: true })).toBe('running'));
});

describe('the words', () => {
  it('says what a run is while it goes', () => {
    expect(runLine(st({ current_run: 12, best_run: 12 }), today)).toBe('Your best so far.');
    expect(runLine(st({ current_run: 4, best_run: 21 }), today)).toBe('Your best is 21 days.');
  });
  it('is kind when the run has gone quiet, and keeps the best', () => expect(runLine(st({ current_run: 0, best_run: 21 }), today)).toBe('Paused for now. Your best is 21 days, and it stays.'));
  it('invites, with no pressure, when nothing has counted', () => expect(runLine(st({}), today)).toBe('It starts with the first thing that counts.'));
  it('says one day in the singular', () => { expect(bigUnit({ current_run: 1 })).toBe('day counted'); expect(bigUnit({ current_run: 2 })).toBe('days counted'); expect(runLine(st({ current_run: 0, best_run: 1 }), today)).toContain('1 day,'); });
  it('says whether today counts', () => { expect(todayLine({ counted_today: true })).toBe('Today counts.'); expect(todayLine({ counted_today: false })).toBe('Today is still open.'); });
  it('explains what grace does', () => { expect(graceLine(0)).toContain('starts again'); expect(graceLine(1)).toBe('One quiet day in a row will not end the run.'); expect(graceLine(3)).toBe('3 quiet days in a row will not end the run.'); });
});

describe('pause', () => {
  it('knows when a pause is on, both ends included', () => {
    const p = { paused_from: '2026-12-01', paused_until: '2026-12-08' };
    expect(isPaused(p, '2026-12-01')).toBe(true); expect(isPaused(p, '2026-12-08')).toBe(true);
    expect(isPaused(p, '2026-11-30')).toBe(false); expect(isPaused(p, '2026-12-09')).toBe(false);
    expect(isPaused({ paused_from: null, paused_until: null }, today)).toBe(false);
  });
  it('says so on the screen', () => expect(runLine(st({ current_run: 5, best_run: 9, paused_from: '2026-12-05', paused_until: '2026-12-12' }), today)).toBe('On pause. Your best is 9 days.'));
  it('builds a pause of a week starting today', () => expect(pauseFor(today, 7)).toEqual({ paused_from: '2026-12-06', paused_until: '2026-12-12' }));
});

describe('cells', () => {
  const c = cells(['2026-12-06', '2026-12-05', '2026-11-20'], today);
  it('covers the last 21 days, oldest first, ending today', () => { expect(c).toHaveLength(21); expect(c[0]?.day).toBe('2026-11-16'); expect(c[20]?.day).toBe(today); });
  it('marks the days that counted', () => expect(c.filter((x) => x.on).map((x) => x.day)).toEqual(['2026-11-20', '2026-12-05', '2026-12-06']));
});

describe('activities', () => {
  it('knows the five', () => { expect(ACTIVITIES.map((a) => a.value)).toEqual(['question', 'mood', 'memory', 'message', 'snap']); expect(isActivity('diary')).toBe(false); });
  it('adds and removes one, keeping the usual order', () => {
    expect(toggled(['question', 'memory'], 'mood')).toEqual(['question', 'mood', 'memory']);
    expect(toggled(['question', 'mood'], 'mood')).toEqual(['question']);
  });
  it('never lets the last one go', () => expect(toggled(['mood'], 'mood')).toEqual(['mood']));
});

describe('photos and videos', () => {
  it('are something a streak can count', () => { expect(isActivity('snap')).toBe(true); expect(ACTIVITIES.map((a) => a.value)).toContain('snap'); });
  it('keep their place in the list when switched on', () => expect(toggled(['question', 'message'], 'snap')).toEqual(['question', 'message', 'snap']));
});

describe('both of us', () => {
  it('cannot count mood, because you could tell whether your partner had checked in', () => {
    expect(bothAllows('mood')).toBe(false);
    expect(bothAllows('snap')).toBe(true);
  });
  it('drops mood when switched on and keeps the rest in order', () => expect(withBoth(['question', 'mood', 'memory'], true)).toEqual(['question', 'memory']));
  it('falls back to photos and videos if mood was all there was', () => expect(withBoth(['mood'], true)).toEqual(['snap']));
  it('leaves everything alone when switched off', () => expect(withBoth(['question', 'mood'], false)).toEqual(['question', 'mood']));
  it('has a snap-style preset that is exactly: photo or video, both of you, every day', () => {
    expect(SNAP_STYLE).toEqual({ counts: ['snap'], needs_both: true, grace_days: 0 });
    expect(isSnapStyle(st(SNAP_STYLE))).toBe(true);
    expect(isSnapStyle(st({ ...SNAP_STYLE, grace_days: 1 }))).toBe(false);
    expect(isSnapStyle(st({ ...SNAP_STYLE, needs_both: false }))).toBe(false);
    expect(isSnapStyle(st({ ...SNAP_STYLE, counts: ['snap', 'memory'] }))).toBe(false);
  });
});

describe('whose turn it is', () => {
  const both = (mine: boolean, partner: boolean) => st({ needs_both: true, mine_today: mine, partner_today: partner });
  it('says nothing when either of you is enough', () => expect(turnLine(st({}), 'Ada')).toBeNull());
  it('says when you have both sent', () => expect(turnLine(both(true, true), 'Ada')).toBe('You have both sent today.'));
  it('says when you are waiting', () => expect(turnLine(both(true, false), 'Ada')).toBe('Waiting for Ada.'));
  it('says when it is your turn', () => expect(turnLine(both(false, true), 'Ada')).toBe('Ada has sent theirs. Your turn.'));
  it('says when neither has', () => expect(turnLine(both(false, false), 'Ada')).toBe('Neither of you has today yet.'));
});

describe('the line in the chat header', () => {
  it('shows the run and whose turn it is', () => expect(chatChip(st({ counts: ['snap'], needs_both: true, mine_today: false, partner_today: true, current_run: 4 }), 'Ada')).toEqual({ run: '4 days', note: 'Ada has sent theirs. Your turn.' }));
  it('shows where today stands when either of you is enough', () => {
    expect(chatChip(st({ counts: ['message'], current_run: 1, counted_today: true }), 'Ada')).toEqual({ run: '1 day', note: 'Today counts.' });
    expect(chatChip(st({ counts: ['message'], current_run: 3 }), 'Ada')?.note).toBe('Today is open.');
  });
  it('stays out of the way when the streak is not about the chat', () => expect(chatChip(st({ counts: ['question', 'memory'] }), 'Ada')).toBeNull());
  it('stays out of the way when it is not running', () => {
    expect(chatChip(st({ counts: ['snap'], mine: false }), 'Ada')).toBeNull();
    expect(chatChip(st({ counts: ['snap'], partner: false }), 'Ada')).toBeNull();
    expect(chatChip(null, 'Ada')).toBeNull();
  });
});
