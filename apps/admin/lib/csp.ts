/**
 * The per-request part of the Content-Security-Policy (the fixed part is in next.config.mjs; browsers enforce both).
 *
 * - Scripts: only Next's own, carrying this request's nonce. No inline script, no third party.
 * - Everything the app fetches goes to its own origin: the browser never talks to Supabase (sign-in, MFA and every RPC run in server actions and
 *   route handlers), so connect-src has no Supabase entry.
 * - Evidence is the one outside thing the page shows: a 60-second signed URL on the project's own storage host, so img-src and media-src name that origin.
 * - style-src keeps 'unsafe-inline' because React and Next emit style attributes, which a nonce cannot cover; scripts are the part that matters.
 */
export function buildCsp({ nonce, supabaseUrl, dev }: { nonce: string; supabaseUrl?: string; dev?: boolean }): string {
  let storage = '';
  try { if (supabaseUrl) storage = new URL(supabaseUrl).origin; } catch { /* no storage origin */ }
  const outside = storage ? ` ${storage}` : '';
  const script = ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'", ...(dev ? ["'unsafe-eval'"] : [])].join(' ');
  return [
    "default-src 'self'",
    `script-src ${script}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${outside}`, // data: carries the TOTP QR code Supabase returns as an SVG data URI
    `media-src 'self' blob:${outside}`,
    "font-src 'self'",
    `connect-src 'self'${dev ? ' ws: wss:' : ''}`,
    "frame-src 'none'",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    ...(dev ? [] : ['upgrade-insecure-requests']),
  ].join('; ');
}

export function newNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}
