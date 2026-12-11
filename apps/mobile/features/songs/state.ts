// Songs for each other. A song is a title, an artist, an optional link and an optional few words. Nothing is fetched from the link.
export type Song = { id: string; author_id: string | null; title: string; artist: string | null; link: string | null; note: string | null; ours: boolean; created_at: string };

export const TITLE_MAX = 120;
export const ARTIST_MAX = 120;
export const LINK_MAX = 500;
export const NOTE_MAX = 500;

/** Null when the link is fine. Only https links are kept, because the app will open it for you. */
export function linkProblem(raw: string): string | null {
  const l = raw.trim();
  if (l === '') return null;
  if (l.length > LINK_MAX) return `The link is ${l.length - LINK_MAX} characters too long.`;
  if (!/^https:\/\/[^\s]+$/i.test(l)) return 'The link has to start with https:// and have no spaces.';
  try { new URL(l); } catch { return 'That does not look like a link that will open.'; }
  return null;
}
/** What a link's owner is called, so the button can say where it goes: "Open on music.example.com". */
export function hostOf(link: string): string | null {
  try { return new URL(link).hostname.replace(/^www\./, '') || null; } catch { return null; }
}

export function songProblem(title: string, artist: string, link: string, note: string): string | null {
  if (title.trim().length === 0) return 'Give the song a name first.';
  if (title.trim().length > TITLE_MAX) return `The name is ${title.trim().length - TITLE_MAX} characters too long. The limit is ${TITLE_MAX}.`;
  if (artist.trim().length > ARTIST_MAX) return `The artist is ${artist.trim().length - ARTIST_MAX} characters too long. The limit is ${ARTIST_MAX}.`;
  const lp = linkProblem(link);
  if (lp) return lp;
  if (note.trim().length > NOTE_MAX) return `The note is ${note.trim().length - NOTE_MAX} characters too long. The limit is ${NOTE_MAX}.`;
  return null;
}

/** Our songs first, then the newest. */
export function orderSongs(songs: Song[]): Song[] {
  return [...songs].sort((a, b) => (a.ours !== b.ours ? (a.ours ? -1 : 1) : a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0));
}
export const byLine = (s: Pick<Song, 'artist'>) => (s.artist && s.artist.trim() ? s.artist.trim() : null);

/** Who it came from, in the viewer's words. */
export const fromLine = (s: Pick<Song, 'author_id'>, me: string | null, partnerName: string) => (s.author_id === null ? null : s.author_id === me ? 'You shared this' : `From ${partnerName}`);
export const canEditSong = (s: Pick<Song, 'author_id'>, me: string | null) => s.author_id === null || s.author_id === me;
