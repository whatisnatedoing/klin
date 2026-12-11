import { describe, expect, it } from 'vitest';
import { canRemovePhoto, freePositions, PHOTO_LIMIT, photoHint, photoPath, room, shrunk } from '../features/photos/state';

describe('photos on an entry or an item', () => {
  it('holds four', () => { expect(PHOTO_LIMIT).toBe(4); expect(room(0)).toBe(4); expect(room(3)).toBe(1); expect(room(4)).toBe(0); expect(room(9)).toBe(0); });
  it('fills the first free places, in order', () => {
    expect(freePositions([], 2)).toEqual([0, 1]);
    expect(freePositions([0, 2], 2)).toEqual([1, 3]);
    expect(freePositions([0, 1, 2], 3)).toEqual([3]);
    expect(freePositions([0, 1, 2, 3], 1)).toEqual([]);
    expect(freePositions([1], 0)).toEqual([]);
  });
  it('keeps diary files in your own folder and bucket files in the space', () => {
    expect(photoPath('diary', 'rel', 'me', 'f1')).toBe('me/f1.jpg');
    expect(photoPath('bucket', 'rel', 'me', 'f1')).toBe('rel/me/f1.jpg');
  });
  it('shrinks to 1600 and never enlarges', () => {
    expect(shrunk(4000, 3000)).toEqual({ width: 1600, height: 1200 });
    expect(shrunk(800, 600)).toEqual({ width: 800, height: 600 });
  });
  it('lets you remove your own photo, and only while the space can be changed', () => {
    expect(canRemovePhoto('me', 'me', true)).toBe(true);
    expect(canRemovePhoto('her', 'me', true)).toBe(false);
    expect(canRemovePhoto('me', 'me', false)).toBe(false);
    expect(canRemovePhoto('me', undefined, true)).toBe(false);
    expect(canRemovePhoto(null, 'me', true)).toBe(false);
  });
  it('only explains when it is full and you could add', () => {
    expect(photoHint(4, true)).toMatch(/most/);
    expect(photoHint(2, true)).toBeNull();
    expect(photoHint(4, false)).toBeNull();
  });
});
