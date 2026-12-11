// Small response helpers. Errors are machine codes the app switches on, never stack traces or database messages.

const headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers });
}

export function fail(code: string, status: number): Response {
  return json({ ok: false, error: code }, status);
}

/** Constant-time string comparison, so a wrong secret leaks nothing about how much of it was right. */
export function safeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const x = enc.encode(a), y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

/** Read a required environment variable, or fail loudly at startup of the request rather than half-working. */
export function need(name: string): string {
  const v = Deno.env.get(name);
  if (!v) throw new Error(`missing_env:${name}`);
  return v;
}
