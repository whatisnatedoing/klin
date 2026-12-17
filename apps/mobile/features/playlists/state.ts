import { PROVIDER_NAME, type Kind, type Provider } from './parse';

const KIND_NAME: Record<Kind, string> = { playlist: 'playlist', album: 'album', track: 'track' };

/** What to call it when nobody gave it a name: "Spotify playlist". */
export const plainName = (p: { provider: Provider; kind: Kind }) => `${PROVIDER_NAME[p.provider]} ${KIND_NAME[p.kind]}`;
export const displayName = (p: { provider: Provider; kind: Kind; title: string | null }) => (p.title && p.title.trim() ? p.title.trim() : plainName(p));
/** Only Spotify can be played inside Klin. */
export const canPlayHere = (p: { provider: Provider }) => p.provider === 'spotify';
