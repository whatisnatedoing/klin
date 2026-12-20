import { describe, expect, it } from 'vitest';
import { gate, isSameOrigin } from './gate';
import { buildCsp } from './csp';
import { errorCode } from './rpc-error';

describe('gate', () => {
  it('sends the signed out to /login', () => {
    expect(gate({ pathname: '/reports', signedIn: false, aal: null })).toEqual({ kind: 'redirect', to: '/login' });
    expect(gate({ pathname: '/mfa', signedIn: false, aal: null })).toEqual({ kind: 'redirect', to: '/login' });
    expect(gate({ pathname: '/login', signedIn: false, aal: null })).toEqual({ kind: 'next' });
  });
  it('sends a password-only session to /mfa', () => {
    expect(gate({ pathname: '/', signedIn: true, aal: 'aal1' })).toEqual({ kind: 'redirect', to: '/mfa' });
    expect(gate({ pathname: '/login', signedIn: true, aal: 'aal1' })).toEqual({ kind: 'redirect', to: '/mfa' });
    expect(gate({ pathname: '/mfa', signedIn: true, aal: 'aal1' })).toEqual({ kind: 'next' });
  });
  it('lets a second-factor session in and keeps it off the sign-in pages', () => {
    expect(gate({ pathname: '/reports', signedIn: true, aal: 'aal2' })).toEqual({ kind: 'next' });
    expect(gate({ pathname: '/login', signedIn: true, aal: 'aal2' })).toEqual({ kind: 'redirect', to: '/' });
    expect(gate({ pathname: '/mfa', signedIn: true, aal: 'aal2' })).toEqual({ kind: 'redirect', to: '/' });
  });
  it('answers API paths with 401, never a redirect', () => {
    expect(gate({ pathname: '/api/evidence', signedIn: false, aal: null })).toEqual({ kind: 'deny', status: 401 });
    expect(gate({ pathname: '/api/evidence', signedIn: true, aal: 'aal1' })).toEqual({ kind: 'deny', status: 401 });
    expect(gate({ pathname: '/api/evidence', signedIn: true, aal: 'aal2' })).toEqual({ kind: 'next' });
  });
});

describe('isSameOrigin', () => {
  it('needs an Origin that matches', () => {
    expect(isSameOrigin('https://admin.klin.app', 'https://admin.klin.app/api/evidence')).toBe(true);
    expect(isSameOrigin('https://evil.example', 'https://admin.klin.app/api/evidence')).toBe(false);
    expect(isSameOrigin(null, 'https://admin.klin.app/api/evidence')).toBe(false);
    expect(isSameOrigin('https://admin.klin.app', 'http://internal:3001/api/evidence', 'https://admin.klin.app')).toBe(true);
  });
});

describe('buildCsp', () => {
  const csp = buildCsp({ nonce: 'abc', supabaseUrl: 'https://xyz.supabase.co/' });
  it('allows scripts only with the nonce', () => {
    expect(csp).toContain("script-src 'self' 'nonce-abc' 'strict-dynamic'");
    expect(csp).not.toContain('unsafe-eval');
  });
  it('lets evidence load from the project storage host only', () => {
    expect(csp).toContain('img-src \'self\' data: blob: https://xyz.supabase.co');
    expect(csp).toContain("connect-src 'self';");
  });
  it('allows eval and sockets only in dev', () => expect(buildCsp({ nonce: 'a', dev: true })).toContain("'unsafe-eval'"));
});

describe('errorCode', () => {
  it('reads the database code from the message', () => {
    expect(errorCode({ message: 'not_authorized' })).toBe('not_authorized');
    expect(errorCode({ message: 'relation "x" does not exist' })).toBe('unknown');
    expect(errorCode(null)).toBe('unknown');
  });
});
