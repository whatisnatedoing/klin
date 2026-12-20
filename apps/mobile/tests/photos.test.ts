import { describe, expect, it } from 'vitest';
import { addWaiting, canRemovePhoto, freePositions, PHOTO_LIMIT, PHOTO_PLACES, pendingRoom, photoHint, photoPath, room, showsLetterPhotos, shrunk, stillWaiting, uploadNotice } from '../features/photos/state';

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

describe('photos on a letter', () => {
  it('keeps letter files in the space folder of the author, in the letter bucket', () => {
    expect(photoPath('letter', 'rel', 'me', 'f1')).toBe('rel/me/f1.jpg');
    expect(PHOTO_PLACES.letter).toEqual({ table: 'letter_media', parent: 'letter_id', owner: 'author_id', bucket: 'letter-media' });
  });
  it('shows them to the author always and to the recipient only once the letter has arrived', () => {
    expect(showsLetterPhotos(true, 'draft')).toBe(true);
    expect(showsLetterPhotos(true, 'scheduled')).toBe(true);
    expect(showsLetterPhotos(true, 'delivered')).toBe(true);
    expect(showsLetterPhotos(false, 'delivered')).toBe(true);
    expect(showsLetterPhotos(false, 'scheduled')).toBe(false);
    expect(showsLetterPhotos(false, 'draft')).toBe(false);
    expect(showsLetterPhotos(true, null)).toBe(false);
  });
});

describe('photos picked before the first save', () => {
  it('counts the saved and the waiting together against the limit of four', () => {
    expect(pendingRoom(0, 0)).toBe(4);
    expect(pendingRoom(1, 2)).toBe(1);
    expect(pendingRoom(2, 2)).toBe(0);
    expect(pendingRoom(4, 3)).toBe(0);
  });
  it('adds new picks after the waiting ones and never past four', () => {
    expect(addWaiting(['a'], ['b', 'c'], 0)).toEqual(['a', 'b', 'c']);
    expect(addWaiting(['a', 'b', 'c'], ['d', 'e'], 0)).toEqual(['a', 'b', 'c', 'd']);
    expect(addWaiting(['a'], ['b', 'c', 'd'], 2)).toEqual(['a', 'b']);
    expect(addWaiting([], ['a'], 4)).toEqual([]);
  });
  it('keeps what did not go in, in order, after an upload that stopped', () => {
    expect(stillWaiting(['a', 'b', 'c'], 0)).toEqual(['a', 'b', 'c']);
    expect(stillWaiting(['a', 'b', 'c'], 2)).toEqual(['c']);
    expect(stillWaiting(['a', 'b'], 2)).toEqual([]);
    expect(stillWaiting(['a'], -1)).toEqual(['a']);
  });
  it('says nothing when everything went in, and otherwise says the words are saved', () => {
    expect(uploadNotice('diary', 3, 3)).toBeNull();
    expect(uploadNotice('diary', 0, 0)).toBeNull();
    expect(uploadNotice('diary', 1, 0)).toBe('Your entry is saved, but the photo could not be added. Check your connection and try again.');
    expect(uploadNotice('letter', 3, 0)).toBe('Your letter is saved, but the 3 photos could not be added. Check your connection and try again.');
    expect(uploadNotice('letter', 3, 1)).toBe('Your letter is saved. 1 photo went in, but 2 could not be added. Check your connection and try again.');
    expect(uploadNotice('diary', 4, 3)).toBe('Your entry is saved. 3 photos went in, but 1 could not be added. Check your connection and try again.');
  });
});
