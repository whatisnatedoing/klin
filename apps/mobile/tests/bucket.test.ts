import { describe, expect, it } from 'vitest';
import { CATEGORIES, DESC_MAX, IDEA_CATEGORIES, TITLE_MAX, applyView, categoryLabel, doneLine, fromIdea, ideasIn, isCategory, isDone, itemProblem, parseTarget, progress, savedIdeaIds, surprise, targetLine, usedCategories, type Idea, type Item } from '../features/bucket/state';
import { targetFor } from '../features/notifications/route';

const today = '2026-12-02';   // Wednesday
const I = (id: string, o: Partial<Item> = {}): Item => ({ id, author_id: 'me', title: `Item ${id}`, description: null, category: 'other', target_on: null, date_idea_id: null, completed_at: null, completion_memory_id: null, created_at: `2026-11-0${id}T10:00:00Z`, ...o });
const D = (id: string, o: Partial<Idea> = {}): Idea => ({ id, title: `Idea ${id}`, description: 'Something small.', category: 'at_home', long_distance_friendly: false, ...o });
const ids = (xs: { id: string }[]) => xs.map((x) => x.id);

describe('writing an item', () => {
  it('limits match the database', () => { expect([TITLE_MAX, DESC_MAX]).toEqual([120, 1000]); });
  it('needs a name, and says how far over a limit is', () => {
    expect(itemProblem('  ', '')).toBe('Give it a name first.');
    expect(itemProblem('Sail at dawn', '')).toBeNull();
    expect(itemProblem('x'.repeat(125), '')).toMatch(/5 characters too long/);
    expect(itemProblem('ok', 'y'.repeat(1003))).toMatch(/3 characters too long/);
  });
});

describe('the optional date', () => {
  it('is nothing when all three boxes are empty', () => { expect(parseTarget('', ' ', '')).toEqual({ ok: true, value: null }); });
  it('reads a real date', () => { expect(parseTarget('14', '2', '2027')).toEqual({ ok: true, value: '2027-02-14' }); });
  it('refuses a half-filled or impossible date', () => {
    expect(parseTarget('14', '', '')).toMatchObject({ ok: false });
    expect(parseTarget('30', '2', '2027')).toMatchObject({ ok: false });
  });
});

describe('categories', () => {
  it('has ten kinds of idea plus travel and other', () => {
    expect(IDEA_CATEGORIES).toHaveLength(10);
    expect(CATEGORIES).toHaveLength(12);
    expect(isCategory('travel')).toBe(true);
    expect(isCategory('nonsense')).toBe(false);
    expect(categoryLabel('long_distance')).toBe('Long distance');
    expect(categoryLabel('???')).toBe('Other');
  });
});

describe('progress', () => {
  it('is plain words, never a percentage', () => {
    expect(progress([]).line).toBe('Nothing on the list yet.');
    const p = progress([I('1', { completed_at: '2026-11-20T10:00:00Z' }), I('2'), I('3')]);
    expect(p).toMatchObject({ done: 1, total: 3, line: '1 of 3 done.' });
    expect(p.ratio).toBeCloseTo(1 / 3);
    expect(progress([I('1', { completed_at: 'x' })]).line).toBe('All 1 done.');
    expect(isDone(I('1'))).toBe(false);
  });
});

describe('the list view', () => {
  const items = [
    I('1', { category: 'travel', target_on: '2027-03-01' }),
    I('2', { category: 'at_home' }),
    I('3', { category: 'travel', target_on: '2026-12-20' }),
    I('4', { category: 'cooking', completed_at: '2026-11-20T10:00:00Z' }),
    I('5', { category: 'cooking', completed_at: '2026-11-25T10:00:00Z' }),
  ];
  it('splits to do from done', () => {
    expect(ids(applyView(items, 'todo', 'all', 'newest')).sort()).toEqual(['1', '2', '3']);
    expect(ids(applyView(items, 'done', 'all', 'newest')).sort()).toEqual(['4', '5']);
  });
  it('newest first by default', () => { expect(ids(applyView(items, 'todo', 'all', 'newest'))).toEqual(['3', '2', '1']); });
  it('soonest puts dated items first, undated after', () => { expect(ids(applyView(items, 'todo', 'all', 'soonest'))).toEqual(['3', '1', '2']); });
  it('by category follows the category order', () => { expect(ids(applyView(items, 'todo', 'all', 'category'))).toEqual(['2', '3', '1']); });
  it('filters by category', () => { expect(ids(applyView(items, 'todo', 'travel', 'newest'))).toEqual(['3', '1']); });
  it('shows the most recently done first', () => { expect(ids(applyView(items, 'done', 'all', 'soonest'))).toEqual(['5', '4']); });
  it('lists only the categories in use for the chosen status', () => {
    expect(usedCategories(items, 'todo')).toEqual(['at_home', 'travel']);
    expect(usedCategories(items, 'done')).toEqual(['cooking']);
  });
  it('does not change the array it was given', () => { const copy = ids(items); applyView(items, 'todo', 'all', 'soonest'); expect(ids(items)).toEqual(copy); });
});

describe('the target line', () => {
  it('says By for a date still to come', () => {
    expect(targetLine({ target_on: '2026-12-05' }, today)).toBe('By Saturday 5 December');
    expect(targetLine({ target_on: today }, today)).toBe('By today');
    expect(targetLine({ target_on: '2026-12-03' }, today)).toBe('By tomorrow');
    expect(targetLine({ target_on: '2026-12-01' }, today)).toBe('Aimed for 1 December'.replace('1 December', 'Tuesday 1 December'));
  });
  it('says Aimed for for a date that has passed, and never late', () => {
    const line = targetLine({ target_on: '2026-11-20' }, today);
    expect(line).toBe('Aimed for Friday 20 November');
    expect(line?.toLowerCase()).not.toMatch(/late|overdue|missed|behind/);
  });
  it('is null without a date', () => { expect(targetLine({ target_on: null }, today)).toBeNull(); });
});

describe('date ideas', () => {
  const ideas = [D('a'), D('b', { category: 'outdoors', long_distance_friendly: true }), D('c', { category: 'long_distance', long_distance_friendly: true })];
  it('filters by category and long distance', () => {
    expect(ids(ideasIn(ideas, 'all', false))).toEqual(['a', 'b', 'c']);
    expect(ids(ideasIn(ideas, 'outdoors', false))).toEqual(['b']);
    expect(ids(ideasIn(ideas, 'all', true))).toEqual(['b', 'c']);
    expect(ids(ideasIn(ideas, 'at_home', true))).toEqual([]);
  });
  it('knows which ideas are already saved', () => {
    expect([...savedIdeaIds([I('1', { date_idea_id: 'a' }), I('2'), I('3', { date_idea_id: 'c' })])].sort()).toEqual(['a', 'c']);
  });
  it('surprise skips saved ideas and the one just shown', () => {
    expect(surprise(ideas, new Set(['a']), 'b', () => 0)?.id).toBe('c');
    expect(surprise(ideas, new Set(), null, () => 0.999)?.id).toBe('c');
  });
  it('falls back to saved ideas when it has to, and to nothing when there is nothing else', () => {
    expect(surprise(ideas, new Set(['a', 'b', 'c']), 'a', () => 0)?.id).toBe('b');
    expect(surprise([D('only')], new Set(), 'only')).toBeNull();
    expect(surprise([], new Set(), null)).toBeNull();
  });
  it('turns an idea into a draft item that remembers where it came from', () => {
    expect(fromIdea(D('a', { title: 'Cook blind' }))).toEqual({ title: 'Cook blind', description: 'Something small.', category: 'at_home', date_idea_id: 'a' });
  });
});

describe('when it was done', () => {
  const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 9).toISOString();
  it('says today, yesterday, or the date', () => {
    expect(doneLine(at(2026, 12, 2), today)).toBe('Done today');
    expect(doneLine(at(2026, 12, 1), today)).toBe('Done yesterday');
    expect(doneLine(at(2026, 11, 12), today)).toBe('Done 12 November');
    expect(doneLine(null, today)).toBeNull();
  });
});

describe('opening one from a notification', () => {
  it('goes to the item, and only with a real id', () => {
    const id = '0b6c1c1e-3f44-4f43-9c1c-6e1b8a1d9d11';
    expect(targetFor({ t: 'bucket', id })).toEqual({ pathname: '/bucket/[id]', params: { id } });
    expect(targetFor({ t: 'bucket', id: 'nope' })).toBeNull();
    expect(targetFor({ t: 'bucket' })).toBeNull();
  });
});
