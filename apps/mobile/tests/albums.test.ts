import { describe, expect, it } from 'vitest';
import { ALBUM_MEMORIES_MAX, ALBUM_TITLE_MAX, albumProblem, canDeleteAlbum, countLine, memberSet, pickAction, roomFor } from '../features/albums/state';

describe('albums', () => {
  it('needs a name of 60 characters or fewer', () => {
    expect(albumProblem('   ')).toMatch(/name/i);
    expect(albumProblem('Jos, December')).toBeNull();
    expect(albumProblem('x'.repeat(ALBUM_TITLE_MAX))).toBeNull();
    expect(albumProblem('x'.repeat(ALBUM_TITLE_MAX + 3))).toMatch(/3 characters too long/);
  });
  it('counts emoji as one character each', () => { expect(albumProblem('💛'.repeat(ALBUM_TITLE_MAX))).toBeNull(); });
  it('says how many memories in plain words', () => {
    expect(countLine(0)).toBe('No memories yet');
    expect(countLine(1)).toBe('1 memory');
    expect(countLine(12)).toBe('12 memories');
  });
  it('lets only the maker delete', () => {
    expect(canDeleteAlbum({ author_id: 'a' }, 'a')).toBe(true);
    expect(canDeleteAlbum({ author_id: 'a' }, 'b')).toBe(false);
  });
  it('knows what is in an album and what a tap means', () => {
    const s = memberSet({ album_memories: [{ memory_id: 'm1' }, { memory_id: 'm2' }] });
    expect(s.has('m1')).toBe(true); expect(s.has('m3')).toBe(false); expect(memberSet(undefined).size).toBe(0);
    expect(pickAction(true)).toBe('remove'); expect(pickAction(false)).toBe('add');
  });
  it('stops at 200', () => { expect(roomFor(ALBUM_MEMORIES_MAX - 1)).toBe(true); expect(roomFor(ALBUM_MEMORIES_MAX)).toBe(false); });
});
