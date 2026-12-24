import { describe, expect, it } from 'vitest';
import { searchTerm } from '../features/memories/list';

describe('memory search term', () => {
  it('needs at least two letters', () => {
    expect(searchTerm('')).toBeNull();
    expect(searchTerm(' a ')).toBeNull();
    expect(searchTerm('Lagos')).toBe('Lagos');
  });
  it('removes everything the filter treats as syntax', () => {
    expect(searchTerm('50% off_now')).toBe('50 off now');
    expect(searchTerm('a",title.eq.x')).toBe('a title.eq.x');
    expect(searchTerm('(x),*:\\')).toBeNull();
  });
  it('tidies spaces and caps the length', () => {
    expect(searchTerm('  first   rainy  walk ')).toBe('first rainy walk');
    expect(searchTerm('x'.repeat(200))!.length).toBe(60);
  });
  it('keeps names with an apostrophe or accents', () => {
    expect(searchTerm("Ada's café")).toBe("Ada's café");
  });
});
