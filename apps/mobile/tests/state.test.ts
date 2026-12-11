import { describe, expect, it } from 'vitest';
import { deriveState, guards, homeFor, isWritable } from '../features/session/state';

const done = { onboarded_at: '2026-11-20T00:00:00Z', deletion_requested_at: null };
const base = { hasSession: true, loaded: true, priv: done, space: null };

describe('where a person belongs', () => {
  it('signed out beats everything', () => expect(deriveState({ ...base, hasSession: false })).toBe('signed_out'));
  it('waits for the data before deciding', () => expect(deriveState({ ...base, loaded: false })).toBe('loading'));
  it('sends someone with no finished setup to onboarding, including a missing private row', () => {
    expect(deriveState({ ...base, priv: { onboarded_at: null, deletion_requested_at: null } })).toBe('onboarding');
    expect(deriveState({ ...base, priv: null })).toBe('onboarding');
  });
  it('a pending deletion wins over a finished setup and over a space', () => {
    expect(deriveState({ ...base, priv: { ...done, deletion_requested_at: '2026-11-22T00:00:00Z' }, space: { id: 'r', status: 'active', partnerName: 'Sam', startedOn: null, partnerId: null, partnerAvatarPath: null, partnerNickname: null } })).toBe('deleting');
  });
  it('maps the space status', () => {
    expect(deriveState(base)).toBe('unpaired');
    expect(deriveState({ ...base, space: { id: 'r', status: 'pending', partnerName: null, startedOn: null, partnerId: null, partnerAvatarPath: null, partnerNickname: null } })).toBe('waiting');
    expect(deriveState({ ...base, space: { id: 'r', status: 'active', partnerName: 'Sam', startedOn: null, partnerId: null, partnerAvatarPath: null, partnerNickname: null } })).toBe('paired');
    expect(deriveState({ ...base, space: { id: 'r', status: 'ended', partnerName: 'Sam', startedOn: null, partnerId: null, partnerAvatarPath: null, partnerNickname: null } })).toBe('archive');
  });
  it('every state has a home route', () => {
    for (const s of ['signed_out', 'onboarding', 'deleting', 'unpaired', 'waiting', 'paired', 'archive'] as const) expect(homeFor(s)).toMatch(/^\//);
  });
});

describe('which screens exist in each state', () => {
  const states = ['loading', 'signed_out', 'onboarding', 'deleting', 'unpaired', 'waiting', 'paired', 'archive'] as const;
  it('keeps the invitation code reachable through the move from unpaired to waiting', () => {
    expect(guards('unpaired').invite).toBe(true);
    expect(guards('waiting').invite).toBe(true);     // the code screen is on top when the state changes; it must not be removed
    expect(guards('paired').invite).toBe(false);
    expect(guards('signed_out').invite).toBe(false);
  });
  it('mounts exactly one of the main areas at a time', () => {
    for (const s of states) {
      const g = guards(s);
      expect([g.auth, g.onboarding, g.restore, g.pairing, g.space].filter(Boolean).length).toBe(s === 'loading' ? 0 : s === 'archive' ? 2 : 1);   // the archive is read as a space and can also start a new one
    }
  });
  it('the account screen is for signed-in people who are not mid-setup or mid-deletion', () => {
    expect(states.filter((s) => guards(s).account)).toEqual(['unpaired', 'waiting', 'paired', 'archive']);
  });
  it('only an active or waiting space can be written to', () => {
    expect(states.filter((s) => isWritable(s))).toEqual(['waiting', 'paired']);
  });
  it('the archive can read the space and also start a new one', () => {
    expect(guards('archive').space).toBe(true);
    expect(guards('archive').pairing).toBe(true);
  });
});
