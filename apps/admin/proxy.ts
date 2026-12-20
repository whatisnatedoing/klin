import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { gate, type Aal } from '@/lib/gate';
import { buildCsp, newNonce } from '@/lib/csp';

/**
 * Runs before every page and API request (Next 16 renamed middleware to proxy). It does three things:
 * 1. gives the request a fresh CSP nonce, so Next can nonce its own scripts;
 * 2. refreshes the Supabase session cookies;
 * 3. sends signed-out visitors to /login and password-only sessions to /mfa.
 * It is a convenience for routing. Authorisation is the database's job: every admin_* function checks role and aal2 itself.
 */
export async function proxy(request: NextRequest) {
  const nonce = newNonce();
  const csp = buildCsp({ nonce, supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL, dev: process.env.NODE_ENV !== 'production' });

  const forwarded = new Headers(request.headers);
  forwarded.set('x-nonce', nonce);
  forwarded.set('content-security-policy', csp);

  let response = NextResponse.next({ request: { headers: forwarded } });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  let signedIn = false;
  let aal: Aal = null;
  if (url && anon) {
    const supabase = createServerClient(url, anon, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(list) {
          for (const { name, value } of list) request.cookies.set(name, value);
          response = NextResponse.next({ request: { headers: forwarded } });
          for (const { name, value, options } of list) response.cookies.set(name, value, options);
        },
      },
      auth: { autoRefreshToken: true, detectSessionInUrl: false },
    });
    // getUser() asks Supabase Auth to verify the token (and refreshes it if it has expired). Do not swap it for getSession() here.
    const { data: { user } } = await supabase.auth.getUser();
    signedIn = !!user;
    if (user) {
      const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      aal = data?.currentLevel === 'aal2' ? 'aal2' : 'aal1';
    }
  }

  const decision = gate({ pathname: request.nextUrl.pathname, signedIn, aal });
  let out: NextResponse = response;
  if (decision.kind === 'redirect') {
    out = NextResponse.redirect(new URL(decision.to, request.url));
    for (const c of response.cookies.getAll()) out.cookies.set(c);
  } else if (decision.kind === 'deny') {
    out = NextResponse.json({ error: 'not_authorized' }, { status: decision.status });
    for (const c of response.cookies.getAll()) out.cookies.set(c);
  }
  out.headers.set('Content-Security-Policy', csp);
  return out;
}

export const config = {
  // Everything except Next's static files and the icon.
  matcher: ['/((?!_next/static|_next/image|icon.svg|favicon.ico|robots.txt).*)'],
};
