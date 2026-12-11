import { describe, expect, it } from 'vitest';
import { ideaOfTheDay, nextUp } from '../features/plan/state';
import { filledCells } from '../features/plan/cells';
import type { Idea, Item } from '../features/bucket/state';

const item = (o: Partial<Item>): Item => ({ id: 'i', author_id: null, title: 't', description: null, category: 'travel', target_on: null, date_idea_id: null, completed_at: null, completion_memory_id: null, created_at: '2026-01-01T00:00:00Z', ...o });
const idea = (id: string): Idea => ({ id, title: id, description: '', category: 'at_home', long_distance_friendly: false });

describe('nextUp', () => {
  it('is the nearest open dated item', () => {
    const a = item({ id: 'a', title: 'Later', target_on: '2027-05-01' });
    const b = item({ id: 'b', title: 'Sooner', target_on: '2027-03-20' });
    expect(nextUp([a, b])?.title).toBe('Sooner');
  });
  it('ignores done items and undated ones', () => {
    expect(nextUp([item({ target_on: '2027-01-01', completed_at: '2026-12-01T00:00:00Z' }), item({})])).toBeNull();
  });
  it('is null for an empty list', () => expect(nextUp([])).toBeNull());
});

describe('ideaOfTheDay', () => {
  const ideas = ['c', 'a', 'b'].map(idea);
  it('is the same all day whatever the order of the list', () => {
    const d = new Date(2026, 11, 5, 9);
    expect(ideaOfTheDay(ideas, d)?.id).toBe(ideaOfTheDay([...ideas].reverse(), new Date(2026, 11, 5, 23))?.id);
  });
  it('changes the next day', () => {
    expect(ideaOfTheDay(ideas, new Date(2026, 11, 5))?.id).not.toBe(ideaOfTheDay(ideas, new Date(2026, 11, 6))?.id);
  });
  it('is null with no ideas', () => expect(ideaOfTheDay([], new Date())).toBeNull());
});

describe('filledCells', () => {
  it('is none until something is done', () => expect(filledCells(0, 8)).toBe(0));
  it('shows at least one cell once anything is done', () => expect(filledCells(1, 40)).toBe(1));
  it('is full only when everything is done', () => { expect(filledCells(39, 40)).toBe(7); expect(filledCells(40, 40)).toBe(8); });
  it('matches the count for eight or fewer', () => expect(filledCells(3, 8)).toBe(3));
});
