import { describe, expect, it } from 'vitest';
import { authMessage, dbMessage, GENERIC, OFFLINE } from '../lib/errors';

describe('error copy', () => {
  it('turns database codes into plain sentences and never leaks unknown messages', () => {
    expect(dbMessage({ message: 'under_age' })).toMatch(/18/);
    expect(dbMessage({ message: 'relation "profiles" does not exist' })).toBe(GENERIC);
    expect(dbMessage(null)).toBe(GENERIC);
  });
  it('recognises being offline', () => {
    expect(dbMessage({ message: 'Network request failed' })).toBe(OFFLINE);
    expect(authMessage({ message: 'TypeError: Failed to fetch' })).toBe(OFFLINE);
  });
  it('sign-in failure does not say which half was wrong', () => {
    const m = authMessage({ code: 'invalid_credentials' });
    expect(m).toMatch(/email and password do not match/);
  });
  it('rate limits and expired codes have their own message', () => {
    expect(authMessage({ status: 429 })).toMatch(/Too many/);
    expect(authMessage({ code: 'otp_expired' })).toMatch(/expired/);
  });
});
