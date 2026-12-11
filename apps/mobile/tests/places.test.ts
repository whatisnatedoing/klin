import { describe, expect, it } from 'vitest';
import { ADDRESS_MAX, NAME_MAX, NOTE_MAX, PLACE_CATEGORIES, applyPlaces, beenLine, isPlaceCategory, mapsUrl, placeCategoryLabel, placeProblem, placesSummary, usedPlaceCategories, type Place } from '../features/places/state';

const today = '2026-12-04';
const P = (id: string, o: Partial<Place> = {}): Place => ({ id, author_id: 'me', name: `Place ${id}`, address: null, note: null, category: 'food', status: 'want', visited_on: null, created_at: `2026-11-0${id}T10:00:00Z`, ...o });
const ids = (xs: { id: string }[]) => xs.map((x) => x.id);

describe('writing a place', () => {
  it('limits match the database', () => { expect([NAME_MAX, ADDRESS_MAX, NOTE_MAX]).toEqual([120, 200, 1000]); });
  it('needs a name and says how far over a limit is', () => {
    expect(placeProblem(' ', '', '')).toBe('Give the place a name first.');
    expect(placeProblem('Ok', '', '')).toBeNull();
    expect(placeProblem('x'.repeat(122), '', '')).toMatch(/2 characters too long/);
    expect(placeProblem('Ok', 'a'.repeat(204), '')).toMatch(/4 characters too long/);
    expect(placeProblem('Ok', '', 'n'.repeat(1001))).toMatch(/1 characters too long/);
  });
  it('knows its kinds', () => {
    expect(PLACE_CATEGORIES).toHaveLength(7);
    expect(isPlaceCategory('food')).toBe(true);
    expect(isPlaceCategory('museum')).toBe(false);
    expect(placeCategoryLabel('stay')).toBe('A place to stay');
    expect(placeCategoryLabel('???')).toBe('Other');
  });
});

describe('open in maps', () => {
  it('uses the name and the address, encoded', () => {
    const u = new URL(mapsUrl({ name: 'Café Bleu & Co', address: 'Maitama, Abuja' }));
    expect(u.origin + u.pathname).toBe('https://www.google.com/maps/search/');
    expect(u.searchParams.get('query')).toBe('Café Bleu & Co, Maitama, Abuja');
  });
  it('falls back to the name alone', () => { expect(new URL(mapsUrl({ name: 'Obudu', address: ' ' })).searchParams.get('query')).toBe('Obudu'); });
});

describe('the lists of places', () => {
  const ps = [P('1'), P('2', { category: 'trip' }), P('3', { status: 'been', visited_on: '2026-11-20' }), P('4', { status: 'been', visited_on: '2026-11-28', category: 'drinks' })];
  it('splits want from been, newest first', () => {
    expect(ids(applyPlaces(ps, 'want', 'all'))).toEqual(['2', '1']);
    expect(ids(applyPlaces(ps, 'been', 'all'))).toEqual(['4', '3']);
  });
  it('filters by kind', () => { expect(ids(applyPlaces(ps, 'want', 'trip'))).toEqual(['2']); });
  it('offers only the kinds in use for the chosen side', () => {
    expect(usedPlaceCategories(ps, 'want')).toEqual(['food', 'trip']);
    expect(usedPlaceCategories(ps, 'been')).toEqual(['food', 'drinks']);
  });
  it('sums up', () => { expect(placesSummary(ps)).toBe('2 to go, 2 been.'); expect(placesSummary([])).toBe('Nothing saved yet.'); });
});

describe('when you went', () => {
  it('says it in words, and not for places not yet been', () => {
    expect(beenLine({ status: 'been', visited_on: today }, today)).toBe('Been today');
    expect(beenLine({ status: 'been', visited_on: '2026-11-28' }, today)).toBe('Been Saturday 28 November');
    expect(beenLine({ status: 'been', visited_on: null }, today)).toBeNull();
    expect(beenLine({ status: 'want', visited_on: null }, today)).toBeNull();
  });
});
