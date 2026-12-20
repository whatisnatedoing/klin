export type Aal = 'aal1' | 'aal2' | null;
export type GateInput = { pathname: string; signedIn: boolean; aal: Aal };
export type Gate = { kind: 'next' } | { kind: 'redirect'; to: '/login' | '/mfa' | '/' } | { kind: 'deny'; status: 401 };

/**
 * What the proxy does with a request. Pure, so it is tested.
 * Signed out -> /login. Signed in without the second factor -> /mfa. API paths answer 401 instead of redirecting.
 * Which role may see what is decided after this, with admin_me, and again by every RPC.
 */
export function gate({ pathname, signedIn, aal }: GateInput): Gate {
  const api = pathname === '/api' || pathname.startsWith('/api/');
  const second = signedIn && aal === 'aal2';

  if (api) return second ? { kind: 'next' } : { kind: 'deny', status: 401 };
  if (pathname === '/login') {
    if (second) return { kind: 'redirect', to: '/' };
    return signedIn ? { kind: 'redirect', to: '/mfa' } : { kind: 'next' };
  }
  if (!signedIn) return { kind: 'redirect', to: '/login' };
  if (pathname === '/mfa') return second ? { kind: 'redirect', to: '/' } : { kind: 'next' };
  return second ? { kind: 'next' } : { kind: 'redirect', to: '/mfa' };
}

/** A POST from another site must not be able to trigger evidence access. Browsers send Origin on every POST. */
export function isSameOrigin(origin: string | null, requestUrl: string, adminUrl?: string): boolean {
  if (!origin) return false;
  const allowed = new Set<string>();
  try { allowed.add(new URL(requestUrl).origin); } catch { /* ignore */ }
  if (adminUrl) { try { allowed.add(new URL(adminUrl).origin); } catch { /* ignore */ } }
  return allowed.has(origin);
}
