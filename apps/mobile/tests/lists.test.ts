import { describe, expect, it } from 'vitest';
import { ITEM_MAX, ITEMS_PER_LIST, LISTS_PER_SPACE, LIST_TITLE_MAX, canDeleteList, countsOf, sortItems, splitItems, summary, tickedBy, titleProblem, withTick, type ListItem } from '../features/lists/state';

const I = (id: string, o: Partial<ListItem> = {}): ListItem => ({ id, list_id: 'L', author_id: 'me', body: `Item ${id}`, checked_at: null, checked_by: null, created_at: `2026-12-0${id}T10:00:00Z`, ...o });
const ids = (xs: { id: string }[]) => xs.map((x) => x.id);

describe('naming a list', () => {
  it('limits match the database', () => { expect([LIST_TITLE_MAX, ITEM_MAX, ITEMS_PER_LIST, LISTS_PER_SPACE]).toEqual([80, 200, 300, 30]); });
  it('needs a name', () => {
    expect(titleProblem('  ')).toBe('Give the list a name first.');
    expect(titleProblem('Packing')).toBeNull();
    expect(titleProblem('x'.repeat(83))).toMatch(/3 characters too long/);
  });
});

describe('adding several at once', () => {
  it('makes one item per line and drops blanks', () => { expect(splitItems('Charger\n\n  Rain jackets  \r\nSnacks')).toEqual(['Charger', 'Rain jackets', 'Snacks']); });
  it('drops bullets and numbers pasted from elsewhere', () => { expect(splitItems('- Bread\n* Eggs\n• Milk\n1. Rice\n2) Beans')).toEqual(['Bread', 'Eggs', 'Milk', 'Rice', 'Beans']); });
  it('keeps a word that only looks like a bullet', () => { expect(splitItems('-5 degrees\n2kg rice')).toEqual(['-5 degrees', '2kg rice']); });
  it('cuts a very long line at the limit', () => { expect(splitItems('y'.repeat(250))[0]).toHaveLength(ITEM_MAX); });
  it('is empty for nothing', () => { expect(splitItems(' \n ')).toEqual([]); });
});

describe('order', () => {
  it('lists open items oldest first, then ticked ones, newest tick first', () => {
    const items = [I('3'), I('1', { checked_at: '2026-12-02T08:00:00Z' }), I('2'), I('4', { checked_at: '2026-12-03T08:00:00Z' })];
    expect(ids(sortItems(items))).toEqual(['2', '3', '4', '1']);
  });
  it('does not change what it was given', () => { const items = [I('2'), I('1')]; sortItems(items); expect(ids(items)).toEqual(['2', '1']); });
});

describe('the summary', () => {
  it('says it in plain words', () => {
    expect(summary(undefined)).toBe('Empty so far');
    expect(summary({ open: 0, done: 0 })).toBe('Empty so far');
    expect(summary({ open: 3, done: 0 })).toBe('3 left');
    expect(summary({ open: 2, done: 4 })).toBe('2 left, 4 ticked');
    expect(summary({ open: 0, done: 5 })).toBe('All 5 ticked');
    expect(summary({ open: 0, done: 1 })).toBe('The one thing is ticked');
  });
  it('counts per list', () => {
    const m = countsOf([{ list_id: 'a', checked_at: null }, { list_id: 'a', checked_at: 'x' }, { list_id: 'b', checked_at: null }]);
    expect(m.get('a')).toEqual({ open: 1, done: 1 });
    expect(m.get('b')).toEqual({ open: 1, done: 0 });
  });
});

describe('who ticked it', () => {
  it('speaks from the viewer side', () => {
    expect(tickedBy({ checked_at: 't', checked_by: 'me' }, 'me', 'Ada')).toBe('You');
    expect(tickedBy({ checked_at: 't', checked_by: 'ada' }, 'me', 'Ada')).toBe('Ada');
    expect(tickedBy({ checked_at: null, checked_by: null }, 'me', 'Ada')).toBeNull();
    expect(tickedBy({ checked_at: 't', checked_by: null }, 'me', 'Ada')).toBeNull();
  });
  it('only the person who made a list, or anyone once they are gone, can delete it', () => {
    expect(canDeleteList({ author_id: 'me' }, 'me')).toBe(true);
    expect(canDeleteList({ author_id: 'ada' }, 'me')).toBe(false);
    expect(canDeleteList({ author_id: null }, 'me')).toBe(true);
  });
});

describe('the instant tick', () => {
  const now = '2026-12-04T09:00:00Z';
  it('ticks and records who', () => { expect(withTick([I('1')], '1', true, 'me', now)[0]).toMatchObject({ checked_at: now, checked_by: 'me' }); });
  it('keeps the first tick if it was already ticked', () => {
    const was = I('1', { checked_at: '2026-12-01T00:00:00Z', checked_by: 'ada' });
    expect(withTick([was], '1', true, 'me', now)[0]).toMatchObject({ checked_at: '2026-12-01T00:00:00Z', checked_by: 'ada' });
  });
  it('unticks and lets go of who', () => { expect(withTick([I('1', { checked_at: 'x', checked_by: 'me' })], '1', false, 'me', now)[0]).toMatchObject({ checked_at: null, checked_by: null }); });
  it('leaves the other items alone', () => { expect(withTick([I('1'), I('2')], '1', true, 'me', now)[1]).toEqual(I('2')); });
});
