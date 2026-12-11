import { describe, expect, it } from 'vitest';
import type { MemoryRow } from '@klin/types';
import { canDelete, favouriteState, mediaBadge, mediaCounts, mediaProblem, filesOf, headline, memoryProblem, monthLabel, photoPaths, sortedMedia, gallery, tidy, whenAndWhere, withMonthHeadings } from '../features/memories/list';

let n = 0;
const mem = (over: Partial<MemoryRow> = {}): MemoryRow => ({
  id: `m${++n}`, relationship_id: 'r', author_id: 'me', title: null, caption: null, happened_on: '2026-11-14', place_name: null,
  created_at: '2026-11-14T10:00:00Z', updated_at: '2026-11-14T10:00:00Z', memory_media: [], memory_favourites: [], ...over,
});
const media = (position: number, thumb = true) => ({ id: `x${position}`, position, storage_path: `r/me/p${position}.jpg`, thumb_path: thumb ? `r/me/p${position}-t.jpg` : null, width: 1600, height: 1200, kind: 'image' as const, duration_ms: null });

describe('what can be saved', () => {
  it('needs a photo or some words', () => {
    expect(memoryProblem({ title: ' ', caption: '', place: '', photoCount: 0 })).toBe('Add a photo or a few words first.');
    expect(memoryProblem({ title: '', caption: '', place: '', photoCount: 1 })).toBeNull();
    expect(memoryProblem({ title: 'Beach', caption: '', place: '', photoCount: 0 })).toBeNull();
  });
  it('keeps to the database limits, counting characters', () => {
    expect(memoryProblem({ title: 'a'.repeat(121), caption: '', place: '', photoCount: 0 })).toMatch(/title/);
    expect(memoryProblem({ title: '', caption: 'a'.repeat(4001), place: '', photoCount: 0 })).toMatch(/caption/);
    expect(memoryProblem({ title: '', caption: '', place: 'a'.repeat(121), photoCount: 1 })).toMatch(/place/);
    expect(memoryProblem({ title: '💗'.repeat(120), caption: '', place: '', photoCount: 0 })).toBeNull();
  });
  it('turns blanks into nothing', () => {
    expect(tidy('  hi  ')).toBe('hi');
    expect(tidy('   ')).toBeNull();
    expect(tidy(null)).toBeNull();
  });
});

describe('the list', () => {
  it('puts a heading wherever the month changes', () => {
    const a = mem({ happened_on: '2026-11-14' }), b = mem({ happened_on: '2026-11-02' }), c = mem({ happened_on: '2026-09-30' });
    expect(withMonthHeadings([a, b, c]).map((i) => (i.type === 'month' ? `# ${i.label}` : i.key))).toEqual(['# November 2026', a.id, b.id, '# September 2026', c.id]);
  });
  it('is empty when there is nothing', () => expect(withMonthHeadings([])).toEqual([]));
  it('names months in words, and the year changes the heading', () => {
    expect(monthLabel('2025-12-31')).toBe('December 2025');
    const items = withMonthHeadings([mem({ happened_on: '2026-01-05' }), mem({ happened_on: '2025-01-05' })]);
    expect(items.filter((i) => i.type === 'month')).toHaveLength(2);
  });
  it('picks a headline: title, else first line of the caption, else the date', () => {
    expect(headline(mem({ title: 'Lagos weekend' }))).toBe('Lagos weekend');
    expect(headline(mem({ caption: 'The beach, finally.\nWe stayed all day.' }))).toBe('The beach, finally.');
    expect(headline(mem({ caption: 'x'.repeat(100) }))).toHaveLength(61);
    expect(headline(mem({ happened_on: '2026-11-14' }))).toBe('14 November 2026');
  });
  it('writes the date with the place when there is one', () => {
    expect(whenAndWhere(mem({ place_name: 'Landmark Beach' }))).toBe('14 November 2026, Landmark Beach');
    expect(whenAndWhere(mem())).toBe('14 November 2026');
  });
});

describe('photos and files', () => {
  it('shows photos in their saved order', () => {
    expect(sortedMedia(mem({ memory_media: [media(2), media(0), media(1)] })).map((x) => x.position)).toEqual([0, 1, 2]);
  });
  it('lists every file to remove, thumbnails included', () => {
    expect(filesOf(mem({ memory_media: [media(0), media(1, false)] }))).toEqual(['r/me/p0.jpg', 'r/me/p0-t.jpg', 'r/me/p1.jpg']);
    expect(filesOf(mem())).toEqual([]);
  });
  it('keeps new photos inside the person\'s own folder in the couple\'s space', () => {
    expect(photoPaths('rel', 'user', 'abc')).toEqual({ full: 'rel/user/abc.jpg', thumb: 'rel/user/abc-t.jpg' });
  });
});

describe('hearts and deleting', () => {
  it('counts hearts and knows which is yours', () => {
    const m = mem({ memory_favourites: [{ user_id: 'me' }, { user_id: 'them' }] });
    expect(favouriteState(m, 'me')).toEqual({ count: 2, mine: true });
    expect(favouriteState(m, 'x')).toEqual({ count: 2, mine: false });
    expect(favouriteState(mem(), 'me')).toEqual({ count: 0, mine: false });
  });
  it('lets only the maker delete', () => {
    expect(canDelete(mem({ author_id: 'me' }), 'me')).toBe(true);
    expect(canDelete(mem({ author_id: 'them' }), 'me')).toBe(false);
    expect(canDelete(mem({ author_id: null }), 'me')).toBe(false);
  });
});

import { fitWithin } from '../features/memories/list';
describe('shrinking photos', () => {
  it('limits the longest side and keeps the shape', () => {
    expect(fitWithin(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(3000, 4000, 1600)).toEqual({ width: 1200, height: 1600 });
    expect(fitWithin(4000, 3000, 480)).toEqual({ width: 480, height: 360 });
  });
  it('never enlarges a small photo', () => {
    expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(1600, 1600, 1600)).toEqual({ width: 1600, height: 1600 });
  });
  it('survives a very thin photo', () => expect(fitWithin(10000, 1, 1600)).toEqual({ width: 1600, height: 1 }));
});

describe('the gallery', () => {
  const ids = (rows: ReturnType<typeof gallery>) => rows.map((r) => (r.type === 'month' ? `# ${r.label}` : r.type === 'large' ? `L:${r.memory.id}` : `P:${r.a.id},${r.b.id}`));
  it('makes the newest of a month big, then pairs the rest', () => {
    const [a, b, c, d] = [mem(), mem(), mem(), mem()] as [MemoryRow, MemoryRow, MemoryRow, MemoryRow];
    expect(ids(gallery([a, b, c, d]))).toEqual(['# November 2026', `L:${a.id}`, `P:${b.id},${c.id}`, `L:${d.id}`]);
  });
  it('starts again under each month', () => {
    const a = mem({ happened_on: '2026-11-14' }), b = mem({ happened_on: '2026-09-30' }), c = mem({ happened_on: '2026-09-02' });
    expect(ids(gallery([a, b, c]))).toEqual(['# November 2026', `L:${a.id}`, '# September 2026', `L:${b.id}`, `L:${c.id}`]);
  });
  it('is empty when there is nothing', () => expect(gallery([])).toEqual([]));
});

describe('photos and videos together', () => {
  const img = { kind: 'image' as const };
  const vid = { kind: 'video' as const };
  it('counts photos and videos', () => {
    expect(mediaCounts([img, vid, img])).toEqual({ photos: 2, videos: 1 });
    expect(mediaCounts([])).toEqual({ photos: 0, videos: 0 });
  });
  it('allows ten in all and three videos', () => {
    expect(mediaProblem([...Array(7).fill(img), ...Array(3).fill(vid)])).toBeNull();
    expect(mediaProblem([...Array(8).fill(img), ...Array(3).fill(vid)])).toMatch(/up to 10/);
    expect(mediaProblem([vid, vid, vid, vid])).toMatch(/up to 3 videos/);
  });
  it('labels a card only when there is something to say', () => {
    expect(mediaBadge([img])).toBeNull();
    expect(mediaBadge([])).toBeNull();
    expect(mediaBadge([img, img, img])).toBe('3 photos');
    expect(mediaBadge([vid])).toBe('A video');
    expect(mediaBadge([vid, vid])).toBe('2 videos');
    expect(mediaBadge([img, vid])).toBe('1 photo and a video');
    expect(mediaBadge([img, img, vid])).toBe('2 photos and a video');
  });
});
