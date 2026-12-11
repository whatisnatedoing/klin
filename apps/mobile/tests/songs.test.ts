import { describe, expect, it } from 'vitest';
import { LINK_MAX, NOTE_MAX, TITLE_MAX, byLine, canEditSong, fromLine, hostOf, linkProblem, orderSongs, songProblem, type Song } from '../features/songs/state';
import { targetFor } from '../features/notifications/route';

const S = (id: string, o: Partial<Song> = {}): Song => ({ id, author_id: 'me', title: `Song ${id}`, artist: null, link: null, note: null, ours: false, created_at: `2026-11-0${id}T10:00:00Z`, ...o });

describe('links', () => {
  it('accepts https and nothing', () => {
    expect(linkProblem('')).toBeNull();
    expect(linkProblem('  https://music.example.com/track/1?x=2  ')).toBeNull();
  });
  it('refuses anything that is not https, or has spaces', () => {
    expect(linkProblem('http://music.example.com')).toMatch(/https/);
    expect(linkProblem('javascript:alert(1)')).toMatch(/https/);
    expect(linkProblem('https://a b')).toMatch(/https/);
    expect(linkProblem('music.example.com')).toMatch(/https/);
    expect(linkProblem('https://' + 'a'.repeat(LINK_MAX))).toMatch(/too long/);
  });
  it('names where a link goes', () => {
    expect(hostOf('https://www.music.example.com/track/1')).toBe('music.example.com');
    expect(hostOf('https://open.example.org/x')).toBe('open.example.org');
    expect(hostOf('nonsense')).toBeNull();
  });
});

describe('sharing a song', () => {
  it('limits match the database', () => { expect([TITLE_MAX, NOTE_MAX, LINK_MAX]).toEqual([120, 500, 500]); });
  it('needs a name, and reports the first problem', () => {
    expect(songProblem(' ', '', '', '')).toBe('Give the song a name first.');
    expect(songProblem('Song', '', 'ftp://x', '')).toMatch(/https/);
    expect(songProblem('Song', 'a'.repeat(125), '', '')).toMatch(/5 characters too long/);
    expect(songProblem('Song', '', '', 'n'.repeat(503))).toMatch(/3 characters too long/);
    expect(songProblem('Song', 'Artist', 'https://x.example.com/1', 'For you')).toBeNull();
  });
});

describe('the shelf', () => {
  it('puts your songs first, then the newest', () => {
    expect(orderSongs([S('1'), S('3'), S('2', { ours: true }), S('4', { ours: true })]).map((s) => s.id)).toEqual(['4', '2', '3', '1']);
  });
  it('speaks from the viewer side', () => {
    expect(fromLine({ author_id: 'me' }, 'me', 'Ada')).toBe('You shared this');
    expect(fromLine({ author_id: 'ada' }, 'me', 'Ada')).toBe('From Ada');
    expect(fromLine({ author_id: null }, 'me', 'Ada')).toBeNull();
  });
  it('only the sharer edits, unless they are gone', () => {
    expect(canEditSong({ author_id: 'me' }, 'me')).toBe(true);
    expect(canEditSong({ author_id: 'ada' }, 'me')).toBe(false);
    expect(canEditSong({ author_id: null }, 'me')).toBe(true);
  });
  it('shows an artist only when there is one', () => { expect(byLine({ artist: ' Sade ' })).toBe('Sade'); expect(byLine({ artist: '  ' })).toBeNull(); expect(byLine({ artist: null })).toBeNull(); });
});

describe('opening one from a notification', () => {
  it('goes to the songs', () => { expect(targetFor({ t: 'song', id: '0b6c1c1e-3f44-4f43-9c1c-6e1b8a1d9d11' })).toEqual({ pathname: '/songs' }); expect(targetFor({ t: 'song' })).toEqual({ pathname: '/songs' }); });
});
