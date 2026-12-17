// Where we are: what the screen should say, how old a position is, how far apart you are. Pure, so every rule has a test.
import type { LocationState, LocationStatus } from './types';

/** The wording the consent was given against. A new wording is a new version, which asks again. Keep in step with the privacy policy. */
export const LOCATION_CONSENT_VERSION = '2026-12-location-v1';

/** A position nobody has refreshed for this long is hidden and removed. Matches the database. */
export const STALE_AFTER_MS = 12 * 60 * 60_000;
/** How often this phone sends its position while Klin is open and you are both sharing. */
export const PUBLISH_EVERY_MS = 60_000;
/** How often the map asks for your partner's position while it is open. */
export const PARTNER_POLL_MS = 30_000;

/** Which screen to show for the status the database gave. */
export function deriveState(s: LocationStatus | null | undefined): LocationState {
  if (!s || !s.in_space) return 'no_space';
  if (s.i_share && s.partner_shares) return 'live';
  if (s.request === 'received') return 'asked';
  if (s.request === 'sent') return 'asking';
  if (s.i_share) return 'partner_off';
  if (s.partner_shares) return 'paused';
  if (s.request === 'declined') return 'declined';
  return 'off';
}

/** True when this phone should be sending its position: you are both sharing and Klin is open. */
export function shouldPublish(s: LocationStatus | null | undefined, appActive: boolean): boolean {
  return appActive && deriveState(s) === 'live';
}

/** "Updated just now", "Updated 5 min ago", "Updated 2 hours ago". A clock that is a little off never shows a time in the future. */
export function updatedText(updatedAt: string | null | undefined, now: Date): string | null {
  if (!updatedAt) return null;
  const t = Date.parse(updatedAt);
  if (!Number.isFinite(t)) return null;
  const mins = Math.floor(Math.max(0, now.getTime() - t) / 60_000);
  if (mins < 1) return 'Updated just now';
  if (mins < 60) return `Updated ${mins} min ago`;
  const hours = Math.floor(mins / 60);
  return `Updated ${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
}

/** The same rule the database applies: a position this old is not shown. */
export function isStale(updatedAt: string | null | undefined, now: Date): boolean {
  if (!updatedAt) return true;
  const t = Date.parse(updatedAt);
  return !Number.isFinite(t) || now.getTime() - t > STALE_AFTER_MS;
}

type Point = { lat: number; lng: number };
/** Straight-line distance in metres (haversine). */
export function metresBetween(a: Point, b: Point): number {
  const R = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** "Under 100 m apart", "About 2.4 km apart", "About 340 km apart". Rounded, because a phone cannot tell better. */
export function apartText(metres: number): string {
  if (!Number.isFinite(metres) || metres < 0) return '';
  if (metres < 100) return 'Under 100 m apart';
  if (metres < 1000) return `About ${Math.round(metres / 50) * 50} m apart`;
  if (metres < 10_000) return `About ${(metres / 1000).toFixed(1)} km apart`;
  return `About ${Math.round(metres / 1000).toLocaleString('en-GB')} km apart`;
}

/** A position that is possible on Earth. Anything else is never sent. */
export function validPoint(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}

/** The headline and the one line under it for each state. `name` is what you call your partner. */
export function stateCopy(state: LocationState, name: string): { title: string; body: string } {
  switch (state) {
    case 'no_space': return { title: 'Where we are', body: 'This is for the two of you, once you are paired.' };
    case 'off': return { title: 'Not sharing', body: `Nobody can see where you are. You can ask ${name} to share with you.` };
    case 'asking': return { title: `Waiting for ${name}`, body: `You have asked ${name}. Nothing is shared unless they say yes.` };
    case 'asked': return { title: `${name} would like to share`, body: 'Say yes and you see each other on a map. Either of you can stop any time.' };
    case 'declined': return { title: `${name} said not now`, body: 'You can ask again tomorrow. Nothing is shared.' };
    case 'partner_off': return { title: `${name} is not sharing`, body: `You are ready, but ${name} has not turned sharing on, so neither of you can see the other. Nothing of yours is kept.` };
    case 'paused': return { title: 'You are not sharing', body: `${name} is still sharing. Turn yours back on to see each other.` };
    case 'live': return { title: 'Sharing', body: `You can see each other while Klin is open.` };
  }
}

/** One short line for the current state, used under the title on the card and the Profile row. */
export function entryLine(state: LocationState, name: string): string {
  switch (state) {
    case 'live': return `Sharing with ${name}`;
    case 'asking': return `Waiting for ${name}`;
    case 'asked': return `${name} would like to share`;
    case 'partner_off': return `${name} is not sharing`;
    case 'paused': return 'You are not sharing';
    case 'declined': return `${name} said not now`;
    default: return 'Off. Nothing is shared';
  }
}
