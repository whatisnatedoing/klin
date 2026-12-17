// Turns whatever a person pasted into a playlist link Klin is willing to keep, or says why not. Pure: no network, no URL class, no clipboard.
//
// Strict on purpose. Only https links on a short list of hosts are accepted, and what comes out is rebuilt from the parts that were checked, never
// the pasted text, so tracking parameters and anything else on the end are gone. The database repeats the host and path check
// (supabase/migrations/20261220000100_playlists.sql): keep the two in step.
//
//   spotify        open.spotify.com                      /[intl-xx/]{playlist|album|track}/{22 letters and digits}
//   apple_music    music.apple.com                       /{xx}/{playlist|album}/[{slug}/]{pl.id | digits}
//   youtube_music  music.youtube.com, youtube.com, www.   /playlist?list={id}   (stored as music.youtube.com)
// Not accepted: spotify.link short links, spotify: URIs, http://, any other scheme or host (look-alikes included).

export type Provider = 'spotify' | 'apple_music' | 'youtube_music';
export type Kind = 'playlist' | 'album' | 'track';

export type PlaylistLink = {
  provider: Provider;
  kind: Kind;
  /** The provider's own id for it. */
  id: string;
  /** The clean link that is stored and opened. */
  url: string;
  /** Spotify only: the page the in-app player loads. Null for everything else. */
  embedUrl: string | null;
};

export type ParseReason = 'empty' | 'too_long' | 'spaces' | 'not_a_link' | 'not_https' | 'short_link' | 'unsupported_host' | 'unsupported_path' | 'bad_id';
export type ParseResult = { ok: true; link: PlaylistLink } | { ok: false; reason: ParseReason; message: string };

export const PASTE_MAX = 2000;
export const URL_MAX = 300;
export const TITLE_MAX = 60;
export const PLAYLIST_LIMIT = 10;

const SUPPORTED = 'Klin can keep Spotify, Apple Music and YouTube Music links.';
const fail = (reason: ParseReason, message: string): ParseResult => ({ ok: false, reason, message });

export const PROVIDER_NAME: Record<Provider, string> = { spotify: 'Spotify', apple_music: 'Apple Music', youtube_music: 'YouTube Music' };

const SPOTIFY_ID = /^[A-Za-z0-9]{22}$/;
const SPOTIFY_LOCALE = /^intl-[a-z]{2}(-[A-Za-z0-9]{2,4})?$/;
const APPLE_STOREFRONT = /^[A-Za-z]{2}$/;
const APPLE_SLUG = /^[A-Za-z0-9%][A-Za-z0-9%._~-]{0,199}$/;
const APPLE_PLAYLIST_ID = /^pl\.[A-Za-z0-9-]{1,80}$/;
const APPLE_ALBUM_ID = /^[0-9]{1,20}$/;
const YOUTUBE_LIST = /^[A-Za-z0-9_-]{10,64}$/;

const SPOTIFY_HOSTS = ['open.spotify.com'];
const APPLE_HOSTS = ['music.apple.com'];
const YOUTUBE_HOSTS = ['music.youtube.com', 'youtube.com', 'www.youtube.com'];

function done(link: Omit<PlaylistLink, 'embedUrl'>): ParseResult {
  if (link.url.length > URL_MAX) return fail('too_long', 'That link is too long for Klin to keep.');
  const embedUrl = link.provider === 'spotify' ? `https://open.spotify.com/embed/${link.kind}/${link.id}` : null;
  return { ok: true, link: { ...link, embedUrl } };
}

/** Splits an https link into host, path segments and query pairs without trusting the platform's URL class. Null if it is not a plain host + path. */
function split(rest: string): { host: string; segments: string[]; query: string } | null {
  const hash = rest.indexOf('#');
  const noHash = hash === -1 ? rest : rest.slice(0, hash);
  const q = noHash.indexOf('?');
  const beforeQuery = q === -1 ? noHash : noHash.slice(0, q);
  const query = q === -1 ? '' : noHash.slice(q + 1);
  const slash = beforeQuery.indexOf('/');
  const host = (slash === -1 ? beforeQuery : beforeQuery.slice(0, slash)).toLowerCase();
  const path = slash === -1 ? '' : beforeQuery.slice(slash);
  if (!/^[a-z0-9.-]+$/.test(host)) return null; // userinfo (@), a port (:) and anything odd end here
  const segments = path.split('/').slice(1);
  if (segments.length > 0 && segments[segments.length - 1] === '') segments.pop(); // one trailing slash is fine
  if (segments.some((s) => s === '')) return null; // "//" inside the path
  return { host, segments, query };
}

export function parsePlaylistLink(input: string): ParseResult {
  const text = typeof input === 'string' ? input.trim() : '';
  if (text === '') return fail('empty', 'Paste a link to a playlist first.');
  if (text.length > PASTE_MAX) return fail('too_long', 'That is too long to be a link. Paste just the link.');
  if (/\s/.test(text)) return fail('spaces', 'Paste just the link, with nothing before or after it.');
  if (/[\\\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060\ufeff]/.test(text)) return fail('not_a_link', 'That does not look like a link that will open.');
  if (/^http:\/\//i.test(text)) return fail('not_https', 'Klin only keeps links that start with https://. Copy the link again from the music app.');
  if (!/^https:\/\//i.test(text)) return fail('not_a_link', `That does not look like a link. Open the playlist in your music app, tap Share, then Copy link. ${SUPPORTED}`);

  const parts = split(text.slice('https://'.length));
  if (!parts) return fail('not_a_link', 'That does not look like a link that will open.');
  const { host, segments, query } = parts;

  if (host === 'spotify.link' || host.endsWith('.spotify.link')) {
    return fail('short_link', 'Spotify short links (spotify.link) cannot be used. In Spotify, open the playlist, tap Share, then Copy link, and paste that one.');
  }
  if (SPOTIFY_HOSTS.includes(host)) return spotify(segments);
  if (APPLE_HOSTS.includes(host)) return apple(segments);
  if (YOUTUBE_HOSTS.includes(host)) return youtube(segments, query);
  return fail('unsupported_host', `Klin cannot use links from ${host.length > 40 ? 'that site' : host}. ${SUPPORTED}`);
}

function spotify(segments: string[]): ParseResult {
  const s = segments.length > 0 && SPOTIFY_LOCALE.test(segments[0] as string) ? segments.slice(1) : segments;
  const [kind, id, ...extra] = s;
  if (kind !== 'playlist' && kind !== 'album' && kind !== 'track') return fail('unsupported_path', 'That Spotify link is not a playlist, album or track. Open the one you want, tap Share, then Copy link.');
  if (id === undefined || extra.length > 0 || !SPOTIFY_ID.test(id)) return fail('bad_id', 'That Spotify link looks cut short or mistyped. Copy it again from Spotify.');
  return done({ provider: 'spotify', kind, id, url: `https://open.spotify.com/${kind}/${id}` });
}

function apple(segments: string[]): ParseResult {
  const [store, kind, ...tail] = segments;
  if (store === undefined || !APPLE_STOREFRONT.test(store) || (kind !== 'playlist' && kind !== 'album')) {
    return fail('unsupported_path', 'That Apple Music link is not a playlist or an album. Open the one you want, tap Share, then Copy link.');
  }
  const id = tail[tail.length - 1];
  const slug = tail.length === 2 ? tail[0] : undefined;
  const idOk = id !== undefined && (kind === 'playlist' ? APPLE_PLAYLIST_ID : APPLE_ALBUM_ID).test(id);
  if (tail.length < 1 || tail.length > 2 || !idOk || (slug !== undefined && !APPLE_SLUG.test(slug))) return fail('bad_id', 'That Apple Music link looks cut short or mistyped. Copy it again from Apple Music.');
  return done({ provider: 'apple_music', kind, id: id as string, url: `https://music.apple.com/${store.toLowerCase()}/${kind}/${slug ? `${slug}/` : ''}${id}` });
}

function youtube(segments: string[], query: string): ParseResult {
  if (segments.length !== 1 || segments[0] !== 'playlist') return fail('unsupported_path', 'That YouTube link is not a playlist. Open the playlist itself, tap Share, then Copy link.');
  const lists = query.split('&').filter((p) => p === 'list' || p.startsWith('list='));
  const values = new Set(lists.map((p) => p.slice(5)));
  const id = [...values][0];
  if (values.size !== 1 || id === undefined || !YOUTUBE_LIST.test(id)) return fail('bad_id', 'That YouTube link looks cut short or mistyped. Copy it again from YouTube Music.');
  return done({ provider: 'youtube_music', kind: 'playlist', id, url: `https://music.youtube.com/playlist?list=${id}` });
}

/** A stored link, checked again before it is shown or opened. Null for anything that would not be accepted if pasted today. */
export function safeLink(stored: string | null | undefined): PlaylistLink | null {
  if (!stored) return null;
  const r = parsePlaylistLink(stored);
  return r.ok && r.link.url === stored ? r.link : null;
}

/** "Open in Spotify", "Open in Apple Music", "Open in YouTube Music". */
export const openLabel = (p: Provider) => `Open in ${PROVIDER_NAME[p]}`;

/** The optional name: trimmed, at most 60 characters, no line breaks. Null means "no name"; a string is the problem. */
export function titleProblem(raw: string): string | null {
  const t = raw.trim();
  if (t.length > TITLE_MAX) return `The name is ${t.length - TITLE_MAX} characters too long. The limit is ${TITLE_MAX}.`;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f-\u009f]/.test(t)) return 'The name cannot have line breaks.';
  return null;
}

// What the in-app player may load or navigate to ----------------------------------------------------------------------------------------------

const EMBED = /^https:\/\/open\.spotify\.com\/embed\/(playlist|album|track)\/[A-Za-z0-9]{22}(\?[^\s#]*)?(#\S*)?$/;
/** True only for Spotify's own player page for one playlist, album or track. */
export const isSpotifyEmbedUrl = (u: string) => EMBED.test(u);

const SPOTIFY_PAGE = /^https:\/\/open\.spotify\.com(\/[A-Za-z0-9/_-]{0,200})?(?:[?#]\S*)?$/;

export type NavigationVerdict = { action: 'allow' } | { action: 'open_outside'; url: string } | { action: 'block' };
/**
 * Decides what to do when the player page tries to go somewhere. The player itself is allowed; a link to another page on open.spotify.com is
 * handed to the real app (query and fragment dropped); everything else is blocked (so nothing else loads inside Klin).
 */
export function navigationVerdict(url: string, embedUrl: string): NavigationVerdict {
  if (url === 'about:blank' || url === embedUrl || (isSpotifyEmbedUrl(url) && url.split(/[?#]/)[0] === embedUrl)) return { action: 'allow' };
  const page = SPOTIFY_PAGE.exec(url);
  if (page && !(page[1] ?? '').startsWith('/embed')) return { action: 'open_outside', url: `https://open.spotify.com${page[1] ?? ''}` };
  return { action: 'block' };
}
