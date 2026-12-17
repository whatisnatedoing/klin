import { describe, expect, it } from 'vitest';
import { PLAYLIST_LIMIT, TITLE_MAX, isSpotifyEmbedUrl, navigationVerdict, openLabel, parsePlaylistLink, safeLink, titleProblem, type ParseReason } from '../features/playlists/parse';

const SP = '37i9dQZF1DXcBWIGoYBM5M';
const ok = (s: string) => { const r = parsePlaylistLink(s); if (!r.ok) throw new Error(`expected ok for ${s}: ${r.message}`); return r.link; };
const no = (s: string, reason?: ParseReason) => { const r = parsePlaylistLink(s); expect(r.ok, s).toBe(false); if (!r.ok) { if (reason) expect(r.reason, s).toBe(reason); expect(r.message.length).toBeGreaterThan(10); } };

describe('Spotify', () => {
  it('accepts playlist, album and track and builds the embed', () => {
    expect(ok(`https://open.spotify.com/playlist/${SP}`)).toEqual({ provider: 'spotify', kind: 'playlist', id: SP, url: `https://open.spotify.com/playlist/${SP}`, embedUrl: `https://open.spotify.com/embed/playlist/${SP}` });
    expect(ok(`https://open.spotify.com/album/${SP}`).embedUrl).toBe(`https://open.spotify.com/embed/album/${SP}`);
    expect(ok(`https://open.spotify.com/track/${SP}`).kind).toBe('track');
  });
  it('drops tracking parameters, fragments and a trailing slash', () => {
    for (const tail of ['?si=abc123', '?si=abc&utm_source=copy-link&pi=x', '#top', '/', '/?si=1#x']) {
      expect(ok(`https://open.spotify.com/playlist/${SP}${tail}`).url, tail).toBe(`https://open.spotify.com/playlist/${SP}`);
    }
  });
  it('ignores a locale prefix', () => {
    expect(ok(`https://open.spotify.com/intl-pt/playlist/${SP}?si=1`).url).toBe(`https://open.spotify.com/playlist/${SP}`);
    expect(ok(`https://open.spotify.com/intl-de/track/${SP}`).kind).toBe('track');
  });
  it('is case-insensitive about scheme and host, not the id', () => {
    expect(ok(`HTTPS://Open.Spotify.COM/playlist/${SP}`).url).toBe(`https://open.spotify.com/playlist/${SP}`);
    expect(ok(`https://open.spotify.com/playlist/${SP.toLowerCase()}`).id).toBe(SP.toLowerCase());
  });
  it('refuses other kinds of page and malformed ids', () => {
    no(`https://open.spotify.com/artist/${SP}`, 'unsupported_path');
    no(`https://open.spotify.com/user/someone/playlist/${SP}`, 'unsupported_path');
    no('https://open.spotify.com/', 'unsupported_path');
    no('https://open.spotify.com/playlist', 'bad_id');
    no('https://open.spotify.com/playlist/short', 'bad_id');
    no(`https://open.spotify.com/playlist/${SP}x`, 'bad_id');
    no(`https://open.spotify.com/playlist/${SP.slice(0, 21)}-`, 'bad_id');
    no(`https://open.spotify.com/playlist/${SP}/extra`, 'bad_id');
    no(`https://open.spotify.com/playlist/%33${SP.slice(2)}`, 'bad_id');
    no(`https://open.spotify.com//playlist/${SP}`, 'not_a_link');
    no(`https://open.spotify.com/intl-xx-yyyyyy/playlist/${SP}`, 'unsupported_path');
  });
  it('does not accept short links or URIs', () => {
    no('https://spotify.link/abc123', 'short_link');
    no('https://spotify.link/', 'short_link');
    no(`spotify:playlist:${SP}`, 'not_a_link');
    no(`https://link.spotify.com/playlist/${SP}`, 'unsupported_host');
    no(`https://play.spotify.com/playlist/${SP}`, 'unsupported_host');
    no(`https://embed.spotify.com/playlist/${SP}`, 'unsupported_host');
  });
});

describe('Apple Music', () => {
  it('accepts playlists and albums, with or without a name in the path', () => {
    expect(ok('https://music.apple.com/gb/playlist/sunday-mornings/pl.u-76oNk1pu2Ee')).toMatchObject({ provider: 'apple_music', kind: 'playlist', id: 'pl.u-76oNk1pu2Ee', embedUrl: null, url: 'https://music.apple.com/gb/playlist/sunday-mornings/pl.u-76oNk1pu2Ee' });
    expect(ok('https://music.apple.com/us/album/1440857781').url).toBe('https://music.apple.com/us/album/1440857781');
    expect(ok('https://music.apple.com/us/album/blue/1440857781?i=1440857800&uo=4&app=music').url).toBe('https://music.apple.com/us/album/blue/1440857781');
    expect(ok('https://music.apple.com/US/playlist/pl.abc123').url).toBe('https://music.apple.com/us/playlist/pl.abc123');
    expect(ok('https://music.apple.com/ng/playlist/caf%C3%A9-nights/pl.abc123/').url).toBe('https://music.apple.com/ng/playlist/caf%C3%A9-nights/pl.abc123');
  });
  it('refuses the wrong shapes', () => {
    no('https://music.apple.com/us/artist/someone/123', 'unsupported_path');
    no('https://music.apple.com/us/album/blue/pl.abc123', 'bad_id');
    no('https://music.apple.com/us/playlist/blue/12345', 'bad_id');
    no('https://music.apple.com/us/album/../1440857781', 'bad_id');
    no('https://music.apple.com/us/album/./1440857781', 'bad_id');
    no('https://music.apple.com/us/album/a/b/1440857781', 'bad_id');
    no('https://music.apple.com/usa/album/1440857781', 'unsupported_path');
    no('https://music.apple.com/album/1440857781', 'unsupported_path');
    no('https://music.apple.com/us/album/', 'bad_id');
    no('https://itunes.apple.com/us/album/1440857781', 'unsupported_host');
    no('https://apple.com/us/album/1440857781', 'unsupported_host');
  });
  it('refuses a link too long to keep', () => {
    no(`https://music.apple.com/us/playlist/${'a'.repeat(200)}/pl.${'b'.repeat(80)}`, 'too_long');
    expect(ok(`https://music.apple.com/us/playlist/${'a'.repeat(200)}/pl.${'b'.repeat(40)}`).url.length).toBeLessThanOrEqual(300);
  });
});

describe('YouTube Music', () => {
  const L = 'PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf';
  it('accepts a playlist from either site and stores it on music.youtube.com', () => {
    for (const h of ['music.youtube.com', 'youtube.com', 'www.youtube.com']) {
      expect(ok(`https://${h}/playlist?list=${L}`)).toEqual({ provider: 'youtube_music', kind: 'playlist', id: L, url: `https://music.youtube.com/playlist?list=${L}`, embedUrl: null });
    }
    expect(ok(`https://music.youtube.com/playlist?si=abc&list=${L}&feature=share`).url).toBe(`https://music.youtube.com/playlist?list=${L}`);
    expect(ok(`https://music.youtube.com/playlist/?list=${L}`).id).toBe(L);
  });
  it('needs a playlist id', () => {
    no('https://music.youtube.com/playlist', 'bad_id');
    no('https://music.youtube.com/playlist?list=', 'bad_id');
    no('https://music.youtube.com/playlist?list=short', 'bad_id');
    no(`https://music.youtube.com/playlist?list=${L}%20x`, 'bad_id');
    no(`https://music.youtube.com/playlist?list=${L}&list=PLzzzzzzzzzzzzzzzzzzz`, 'bad_id');
    no(`https://music.youtube.com/playlist?xlist=${L}`, 'bad_id');
  });
  it('refuses videos, channels and other YouTube hosts', () => {
    no(`https://music.youtube.com/watch?v=dQw4w9WgXcQ&list=${L}`, 'unsupported_path');
    no('https://www.youtube.com/@someone', 'unsupported_path');
    no(`https://youtu.be/dQw4w9WgXcQ?list=${L}`, 'unsupported_host');
    no(`https://m.youtube.com/playlist?list=${L}`, 'unsupported_host');
    no(`https://youtube.com.evil.com/playlist?list=${L}`, 'unsupported_host');
  });
});

describe('hosts and schemes', () => {
  const evil = [
    `https://open.spotify.com.evil.com/playlist/${SP}`,
    `https://evil.com/open.spotify.com/playlist/${SP}`,
    `https://evil.com/?u=https://open.spotify.com/playlist/${SP}`,
    `https://notopen.spotify.com/playlist/${SP}`,
    `https://open-spotify.com/playlist/${SP}`,
    `https://open.spotify.com@evil.com/playlist/${SP}`,
    `https://evil.com@open.spotify.com/playlist/${SP}`,
    `https://open.spotify.com:8443/playlist/${SP}`,
    `https://open.spotify.com./playlist/${SP}`,
    `https://open.spotify.com\\@evil.com/playlist/${SP}`,
    `https://open.spotify.com\\.evil.com/playlist/${SP}`,
    `https://\u043epen.spotify.com/playlist/${SP}`,
    `https://music.apple.com.evil.com/us/album/1440857781`,
    `https://music.youtube.com.evil.com/playlist?list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf`,
    'https://deezer.com/playlist/123',
    'https://soundcloud.com/a/sets/b',
    'https://127.0.0.1/playlist/x',
    'https://localhost/x',
  ];
  it.each(evil)('refuses %s', (u) => { no(u); });
  it('refuses http and other schemes', () => {
    no(`http://open.spotify.com/playlist/${SP}`, 'not_https');
    no(`HTTP://open.spotify.com/playlist/${SP}`, 'not_https');
    for (const u of ['javascript:alert(1)', 'data:text/html,<b>x</b>', 'file:///etc/passwd', 'ftp://open.spotify.com/playlist/x', 'intent://open.spotify.com/#Intent;end', 'spotify://playlist/x', 'blob:https://open.spotify.com/x', `//open.spotify.com/playlist/${SP}`, `open.spotify.com/playlist/${SP}`, 'https:open.spotify.com/x', 'https:/open.spotify.com/x']) no(u, 'not_a_link');
  });
  it('refuses the empty and the huge', () => {
    for (const u of ['', '   ', '\n']) no(u, 'empty');
    no(`https://open.spotify.com/playlist/${SP}?${'a'.repeat(2000)}`, 'too_long');
    expect(parsePlaylistLink(undefined as unknown as string).ok).toBe(false);
    expect(parsePlaylistLink(42 as unknown as string).ok).toBe(false);
  });
});

describe('whitespace and stray characters', () => {
  it('trims the ends', () => {
    expect(ok(`  https://open.spotify.com/playlist/${SP}  `).id).toBe(SP);
    expect(ok(`\n\thttps://open.spotify.com/playlist/${SP}\r\n`).id).toBe(SP);
    expect(ok(`\u00a0https://open.spotify.com/playlist/${SP}\u00a0`).id).toBe(SP);
  });
  it('refuses text around or inside the link', () => {
    no(`Listen: https://open.spotify.com/playlist/${SP}`, 'spaces');
    no(`https://open.spotify.com/playlist/${SP} https://evil.com`, 'spaces');
    no(`https://open.spotify.com/playlist/${SP}\nhttps://evil.com`, 'spaces');
    no(`https://open.spotify.com/play list/${SP}`, 'spaces');
  });
  it('refuses invisible characters', () => {
    no(`https://open.spotify.com/playlist/${SP}\u200b`, 'not_a_link');
    no(`https://open.spotify.com/\u200bplaylist/${SP}`, 'not_a_link');
    no(`https://open.spotify.com/playlist/${SP}\u0000`, 'not_a_link');
    no(`https://open.spotify.com/play\ufefflist/${SP}`, 'spaces');
    expect(ok(`\ufeffhttps://open.spotify.com/playlist/${SP}\ufeff`).url).toBe(`https://open.spotify.com/playlist/${SP}`); // a stray byte-order mark at either end is trimmed like a space
  });
  it('gives friendly messages', () => {
    const m = (s: string) => { const r = parsePlaylistLink(s); return r.ok ? '' : r.message; };
    expect(m('')).toBe('Paste a link to a playlist first.');
    expect(m('https://deezer.com/x')).toContain('Spotify, Apple Music and YouTube Music');
    expect(m('http://open.spotify.com/x')).toContain('https://');
    expect(m('https://spotify.link/x')).toContain('Copy link');
    expect(m('https://open.spotify.com.evil.com/x')).not.toContain('evil.com/x');
  });
});

describe('what the output is made of', () => {
  it('never carries anything from the pasted text beyond the checked parts', () => {
    const l = ok(`https://open.spotify.com/intl-fr/playlist/${SP}?si=SECRET&utm_medium=x#frag`);
    expect(JSON.stringify(l)).not.toMatch(/SECRET|utm|frag|intl/);
  });
  it('only Spotify gets an embed, and it is itself a valid embed url', () => {
    expect(ok('https://music.apple.com/us/album/1440857781').embedUrl).toBeNull();
    expect(ok('https://music.youtube.com/playlist?list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf').embedUrl).toBeNull();
    expect(isSpotifyEmbedUrl(ok(`https://open.spotify.com/track/${SP}`).embedUrl as string)).toBe(true);
  });
  it('is idempotent on its own output, which is how stored links are rechecked', () => {
    for (const u of [`https://open.spotify.com/playlist/${SP}`, 'https://music.apple.com/us/album/blue/1440857781', 'https://music.youtube.com/playlist?list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf']) {
      expect(ok(ok(u).url)).toEqual(ok(u));
      expect(safeLink(u)?.url).toBe(u);
    }
    expect(safeLink(`https://open.spotify.com/playlist/${SP}?si=1`)).toBeNull();
    expect(safeLink('https://evil.com')).toBeNull();
    expect(safeLink(null)).toBeNull();
  });
  it('labels', () => {
    expect(openLabel('spotify')).toBe('Open in Spotify');
    expect(openLabel('apple_music')).toBe('Open in Apple Music');
    expect(openLabel('youtube_music')).toBe('Open in YouTube Music');
    expect(PLAYLIST_LIMIT).toBe(10);
  });
});

describe('names', () => {
  it('allows empty, short and exactly 60; refuses longer or multi-line', () => {
    expect(titleProblem('')).toBeNull();
    expect(titleProblem('  Our drive  ')).toBeNull();
    expect(titleProblem('x'.repeat(TITLE_MAX))).toBeNull();
    expect(titleProblem('x'.repeat(TITLE_MAX + 3))).toContain('3 characters too long');
    expect(titleProblem('a\nb')).toContain('line breaks');
  });
});

describe('the player may only go to the player', () => {
  const embed = `https://open.spotify.com/embed/playlist/${SP}`;
  const v = (u: string) => navigationVerdict(u, embed);
  it('allows its own page', () => {
    expect(v(embed)).toEqual({ action: 'allow' });
    expect(v(`${embed}?utm_source=oembed`)).toEqual({ action: 'allow' });
    expect(v('about:blank')).toEqual({ action: 'allow' });
  });
  it('sends Spotify pages to the real app, cleaned', () => {
    expect(v(`https://open.spotify.com/playlist/${SP}?si=1`)).toEqual({ action: 'open_outside', url: `https://open.spotify.com/playlist/${SP}` });
    expect(v('https://open.spotify.com/artist/abc123#x')).toEqual({ action: 'open_outside', url: 'https://open.spotify.com/artist/abc123' });
  });
  it('blocks everything else', () => {
    for (const u of ['https://evil.com/', 'https://open.spotify.com.evil.com/x', 'http://open.spotify.com/x', 'https://accounts.spotify.com/login', 'https://www.spotify.com/premium', 'https://open.spotify.com@evil.com/', 'javascript:alert(1)', 'intent://x', 'file:///etc/hosts', `https://open.spotify.com/embed/track/${SP}`, 'https://open.spotify.com/a b', 'https://open.spotify.com:444/x', 'https://music.apple.com/us/album/1']) {
      expect(v(u), u).toEqual({ action: 'block' });
    }
  });
});

describe('names and messages', () => {
  it('names a link by its title, or by what it is', async () => {
    const { displayName, plainName, canPlayHere } = await import('../features/playlists/state');
    expect(displayName({ provider: 'spotify', kind: 'playlist', title: '  Our drive home ' })).toBe('Our drive home');
    expect(displayName({ provider: 'apple_music', kind: 'album', title: null })).toBe('Apple Music album');
    expect(plainName({ provider: 'youtube_music', kind: 'playlist' })).toBe('YouTube Music playlist');
    expect(canPlayHere({ provider: 'spotify' })).toBe(true);
    expect(canPlayHere({ provider: 'apple_music' })).toBe(false);
  });
  it('turns the database codes for links into plain sentences', async () => {
    const { dbMessage, GENERIC } = await import('../lib/errors');
    for (const code of ['invalid_link', 'invalid_title', 'already_added', 'limit_reached', 'not_found']) expect(dbMessage({ message: code }), code).not.toBe(GENERIC);
  });
});
