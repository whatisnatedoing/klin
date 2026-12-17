import { describe, expect, it } from 'vitest';
import { apartText, deriveState, entryLine, isStale, metresBetween, shouldPublish, stateCopy, updatedText, validPoint } from '../features/location/state';
import type { LocationStatus } from '../features/location/types';

const base: LocationStatus = { in_space: true, consent: true, i_share: false, partner_shares: false, request: 'none' };
const st = (o: Partial<LocationStatus>): LocationStatus => ({ ...base, ...o });
const NOW = new Date('2026-12-19T12:00:00Z');
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();

describe('location state', () => {
  it('has no map without a space, or before the status is known', () => {
    expect(deriveState(null)).toBe('no_space');
    expect(deriveState(st({ in_space: false }))).toBe('no_space');
  });
  it('is off until someone asks', () => {
    expect(deriveState(st({}))).toBe('off');
    expect(deriveState(st({ consent: false }))).toBe('off');
  });
  it('tells the asker to wait, and the other person to answer', () => {
    expect(deriveState(st({ request: 'sent' }))).toBe('asking');
    expect(deriveState(st({ request: 'received' }))).toBe('asked');
    expect(deriveState(st({ request: 'declined' }))).toBe('declined');
  });
  it('is live only when both are sharing', () => {
    expect(deriveState(st({ i_share: true, partner_shares: true }))).toBe('live');
    expect(deriveState(st({ i_share: true }))).toBe('partner_off');
    expect(deriveState(st({ partner_shares: true }))).toBe('paused');
  });
  it('lets a request be answered even while one switch is already on', () => {
    expect(deriveState(st({ i_share: true, request: 'received' }))).toBe('asked');
    expect(deriveState(st({ i_share: true, request: 'sent' }))).toBe('asking');
    expect(deriveState(st({ i_share: true, partner_shares: true, request: 'received' }))).toBe('live');
  });
  it('sends a position only while Klin is open and you are both sharing', () => {
    const live = st({ i_share: true, partner_shares: true });
    expect(shouldPublish(live, true)).toBe(true);
    expect(shouldPublish(live, false)).toBe(false);
    expect(shouldPublish(st({ i_share: true }), true)).toBe(false);
    expect(shouldPublish(st({ partner_shares: true }), true)).toBe(false);
    expect(shouldPublish(null, true)).toBe(false);
  });
  it('says something honest in every state', () => {
    for (const s of ['no_space', 'off', 'asking', 'asked', 'declined', 'partner_off', 'paused', 'live'] as const) {
      const { title, body } = stateCopy(s, 'Ada');
      expect(title.length).toBeGreaterThan(0);
      expect(body).not.toMatch(/\.\./);
      expect(entryLine(s, 'Ada').length).toBeGreaterThan(0);
    }
    expect(stateCopy('partner_off', 'Ada').body).toMatch(/Nothing of yours is kept/);
  });
});

describe('how old a position is', () => {
  it('reads like a person would say it', () => {
    expect(updatedText(ago(10_000), NOW)).toBe('Updated just now');
    expect(updatedText(ago(60_000), NOW)).toBe('Updated 1 min ago');
    expect(updatedText(ago(5 * 60_000 + 30_000), NOW)).toBe('Updated 5 min ago');
    expect(updatedText(ago(59 * 60_000), NOW)).toBe('Updated 59 min ago');
    expect(updatedText(ago(60 * 60_000), NOW)).toBe('Updated 1 hour ago');
    expect(updatedText(ago(150 * 60_000), NOW)).toBe('Updated 2 hours ago');
  });
  it('never shows a time in the future, and shows nothing for nothing', () => {
    expect(updatedText(new Date(NOW.getTime() + 90_000).toISOString(), NOW)).toBe('Updated just now');
    expect(updatedText(null, NOW)).toBeNull();
    expect(updatedText('not a date', NOW)).toBeNull();
  });
  it('treats 12 hours as the edge, as the database does', () => {
    expect(isStale(ago(11 * 3_600_000 + 59 * 60_000), NOW)).toBe(false);
    expect(isStale(ago(12 * 3_600_000), NOW)).toBe(false);
    expect(isStale(ago(12 * 3_600_000 + 1000), NOW)).toBe(true);
    expect(isStale(null, NOW)).toBe(true);
    expect(isStale('nope', NOW)).toBe(true);
  });
});

describe('distance apart', () => {
  it('measures a known pair: Abuja to Lagos is about 530 km', () => {
    const km = metresBetween({ lat: 9.0765, lng: 7.3986 }, { lat: 6.5244, lng: 3.3792 }) / 1000;
    expect(km).toBeGreaterThan(520);
    expect(km).toBeLessThan(545);
    expect(metresBetween({ lat: 1, lng: 1 }, { lat: 1, lng: 1 })).toBe(0);
  });
  it('rounds to what a phone can tell', () => {
    expect(apartText(40)).toBe('Under 100 m apart');
    expect(apartText(420)).toBe('About 400 m apart');
    expect(apartText(2430)).toBe('About 2.4 km apart');
    expect(apartText(533_400)).toBe('About 533 km apart');
    expect(apartText(NaN)).toBe('');
  });
  it('refuses a position that cannot exist', () => {
    expect(validPoint(6.45, 3.39)).toBe(true);
    expect(validPoint(91, 0)).toBe(false);
    expect(validPoint(0, -181)).toBe(false);
    expect(validPoint(NaN, 0)).toBe(false);
    expect(validPoint(0, Infinity)).toBe(false);
  });
});
