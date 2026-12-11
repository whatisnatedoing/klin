import { describe, expect, it } from 'vitest';
import { BODY_MAX, COMMENT_MAX, TITLE_MAX, byMonth, commentProblem, dateBlock, entryProblem, excerpt, headline, inScope, lastWritten, matchRange, searchProblem, snippet, stepDay, visibilityChoices, wordCount, wordsLabel, type DiaryEntry } from '../features/diary/state';
import { targetFor } from '../features/notifications/route';

const e = (id: string, on: string, o: Partial<DiaryEntry> = {}): DiaryEntry => ({ id, author_id: 'me', visibility: 'private', title: null, body: 'Body', entry_on: on, favourite: false, created_at: `${on}T10:00:00Z`, ...o });

describe('writing an entry', () => {
  it('needs words, and the limits match the database', () => {
    expect([TITLE_MAX, BODY_MAX, COMMENT_MAX]).toEqual([120, 10000, 1000]);
    expect(entryProblem('', '')).not.toBeNull();
    expect(entryProblem('Title', '  \n ')).not.toBeNull();
    expect(entryProblem('', 'A line.')).toBeNull();
    expect(entryProblem('', 'x'.repeat(10001))).toMatch(/1 characters too long/);
    expect(entryProblem('t'.repeat(121), 'ok')).toMatch(/title is 1 characters too long/);
  });
  it('checks comments too', () => {
    expect(commentProblem(' ')).not.toBeNull();
    expect(commentProblem('Me too.')).toBeNull();
    expect(commentProblem('x'.repeat(1001))).toMatch(/1 characters too long/);
  });
});

describe('describing an entry', () => {
  it('uses the title when there is one, otherwise the opening of the text', () => {
    expect(headline({ title: 'Sunday', body: 'Long text' })).toBe('Sunday');
    const h = headline({ title: '  ', body: 'We walked by the river all afternoon and did not say much, and it was perfect.' });
    expect(h.length).toBeLessThanOrEqual(56);
    expect(h.endsWith('…')).toBe(true);
    expect(h.startsWith('We walked by the river')).toBe(true);
    expect(headline({ title: null, body: 'Short.' })).toBe('Short.');
  });
  it('does not repeat the headline in the excerpt', () => {
    expect(excerpt({ title: null, body: 'Short.' })).toBe('');
    expect(excerpt({ title: 'Sunday', body: 'We walked.' })).toBe('We walked.');
    const body = `${'a'.repeat(56)} and then the rest of it`;
    expect(excerpt({ title: null, body })).toBe('and then the rest of it');
  });
  it('counts words', () => {
    expect(wordCount('')).toBe(0);
    expect(wordsLabel('one')).toBe('1 word');
    expect(wordsLabel('one two  three\nfour')).toBe('4 words');
  });
  it('shows the date as a day and a short month', () => { expect(dateBlock('2026-12-02')).toEqual({ day: '2', month: 'Dec' }); });
});

describe('search', () => {
  it('waits for two letters', () => { expect(searchProblem('a')).not.toBeNull(); expect(searchProblem(' ab ')).toBeNull(); });
  it('shows the words around the first match', () => {
    const body = 'We started late. The river was calm and the light was golden when we finally sat down to eat.';
    const s = snippet(body, 'GOLDEN', 20);
    expect(s.toLowerCase()).toContain('golden');
    expect(s.startsWith('…')).toBe(true);
    expect(s.length).toBeLessThan(body.length);
  });
  it('finds where to mark the match, ignoring case', () => {
    expect(matchRange('The River', 'river')).toEqual([4, 9]);
    expect(matchRange('nothing', 'river')).toBeNull();
  });
});

describe('the lists', () => {
  const rows = [
    e('1', '2026-12-01'),
    e('2', '2026-12-02', { visibility: 'shared', favourite: true }),
    e('3', '2026-11-20', { author_id: 'them', visibility: 'shared' }),
    e('4', '2026-11-20', { created_at: '2026-11-20T18:00:00Z', favourite: true }),
  ];
  it('Mine is everything you wrote, Ours is everything shared by either of you, newest first', () => {
    expect(inScope(rows, 'mine', 'me', false).map((x) => x.id)).toEqual(['2', '1', '4']);
    expect(inScope(rows, 'ours', 'me', false).map((x) => x.id)).toEqual(['2', '3']);
  });
  it('favourites are yours only', () => {
    expect(inScope(rows, 'mine', 'me', true).map((x) => x.id)).toEqual(['2', '4']);
    expect(inScope([e('5', '2026-12-01', { author_id: 'them', visibility: 'shared', favourite: true })], 'ours', 'me', true)).toEqual([]);
  });
  it('groups under months and leaves the current year off', () => {
    const m = byMonth(inScope(rows, 'mine', 'me', false), '2026-12-02');
    expect(m.map((x) => [x.label, x.entries.length])).toEqual([['December', 2], ['November', 1]]);
    expect(byMonth([e('9', '2025-03-04')], '2026-12-02')[0]?.label).toBe('March 2025');
  });
});

describe('when you last wrote', () => {
  const today = '2026-12-02';
  it('is plain, never a streak', () => {
    expect(lastWritten([], 'me', today)).toBe('Nothing yet. A line is enough.');
    expect(lastWritten([e('1', today)], 'me', today)).toBe('You wrote today.');
    expect(lastWritten([e('1', '2026-12-01')], 'me', today)).toBe('You wrote yesterday.');
    expect(lastWritten([e('1', '2026-11-27')], 'me', today)).toBe('Last entry 5 days ago.');
    expect(lastWritten([e('1', '2026-10-30')], 'me', today)).toBe('Last entry 5 weeks ago.');
    expect(lastWritten([e('1', '2026-05-01')], 'me', today)).toBe('Last entry a while ago.');
    expect(lastWritten([e('1', today, { author_id: 'them' })], 'me', today)).toBe('Nothing yet. A line is enough.');
  });
});

describe('sharing and dates', () => {
  it('says what each choice means', () => {
    const c = visibilityChoices('Ada');
    expect(c.map((x) => x.value)).toEqual(['private', 'shared']);
    expect(c[1]?.label).toBe('With Ada');
  });
  it('steps a day back freely and forward only up to today', () => {
    expect(stepDay('2026-12-02', -1, '2026-12-02')).toBe('2026-12-01');
    expect(stepDay('2026-12-02', 1, '2026-12-02')).toBe('2026-12-02');
  });
});

describe('a notification about it', () => {
  const id = '3f2b8c1e-9d4a-4b6e-8f1a-2c7d5e9a0b11';
  it('opens that entry', () => { expect(targetFor({ t: 'diary', id })).toEqual({ pathname: '/diary/[id]', params: { id } }); });
  it('opens nothing without a real id', () => { expect(targetFor({ t: 'diary' })).toBeNull(); expect(targetFor({ t: 'diary', id: '../../x' })).toBeNull(); });
});
