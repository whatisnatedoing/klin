import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { handle, type Deps } from '../../../supabase/functions/call-token/handler';
import { liveKitToken } from '../../../supabase/functions/_shared/livekit';

const b64 = (s: string) => JSON.parse(Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString());

describe('LiveKit token', () => {
  it('is a valid HS256 token for one room, signed with the secret', async () => {
    const t = await liveKitToken({ apiKey: 'APIkey', apiSecret: 'sekret', identity: 'user-1', room: 'call-1', now: 1_800_000_000 });
    const [h, c, s] = t.split('.') as [string, string, string];
    expect(b64(h)).toEqual({ alg: 'HS256', typ: 'JWT' });
    const claims = b64(c);
    expect(claims).toMatchObject({ iss: 'APIkey', sub: 'user-1', nbf: 1_800_000_000, exp: 1_800_003_600 });
    expect(claims.video).toEqual({ room: 'call-1', roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: false });
    const expected = createHmac('sha256', 'sekret').update(`${h}.${c}`).digest('base64url');
    expect(s).toBe(expected);
  });
  it('gives no admin or recording rights', async () => {
    const t = await liveKitToken({ apiKey: 'k', apiSecret: 's', identity: 'u', room: 'r' });
    const v = b64(t.split('.')[1]!).video;
    expect(Object.keys(v).sort()).toEqual(['canPublish', 'canPublishData', 'canSubscribe', 'room', 'roomJoin']);
  });
});

type Call = { id: string; caller_id: string; callee_id: string; status: string; kind: string };
const ID = '3f6e2f0e-2a4b-4b1a-9a53-3b1c8f0d1e11';
function deps(opts: { me?: string | null; call?: Call | null; dbError?: boolean; env?: Partial<{ url: string; key: string; secret: string }> }): Deps {
  const me = opts.me === undefined ? 'caller' : opts.me;
  const sb = {
    auth: { getUser: async () => ({ data: { user: me ? { id: me } : null } }) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => (opts.dbError ? { data: null, error: { message: 'x' } } : { data: opts.call ?? null, error: null }) }) }) }),
  };
  return { user: () => sb as never, env: () => ({ url: 'wss://lk.test', key: 'k', secret: 's', ...opts.env }), now: () => 1_800_000_000 };
}
const req = (body: unknown, method = 'POST') => new Request('https://x.test/call-token', { method, body: method === 'POST' ? JSON.stringify(body) : undefined });
const call = (over: Partial<Call> = {}): Call => ({ id: ID, caller_id: 'caller', callee_id: 'callee', status: 'ringing', kind: 'audio', ...over });

describe('call-token', () => {
  it('only takes POST, and says when calls are not set up', async () => {
    expect((await handle(req({}, 'GET'), deps({}))).status).toBe(405);
    expect((await handle(req({ call_id: ID }), deps({ env: { secret: '' }, call: call() }))).status).toBe(503);
  });
  it('needs a signed-in person and a real call id', async () => {
    expect((await handle(req({ call_id: ID }), deps({ me: null }))).status).toBe(401);
    expect((await handle(req({ call_id: 'nope' }), deps({}))).status).toBe(400);
    expect((await handle(req({}), deps({}))).status).toBe(400);
  });
  it('lets the caller in while it rings', async () => {
    const res = await handle(req({ call_id: ID }), deps({ call: call() }));
    const body = await res.json() as { ok: boolean; url: string; token: string; kind: string };
    expect(res.status).toBe(200);
    expect(body).toMatchObject({ ok: true, url: 'wss://lk.test', kind: 'audio' });
    expect(b64(body.token.split('.')[1]!)).toMatchObject({ sub: 'caller', video: { room: ID } });
  });
  it('lets the person called in only after they answer', async () => {
    expect((await handle(req({ call_id: ID }), deps({ me: 'callee', call: call() }))).status).toBe(409);
    expect((await handle(req({ call_id: ID }), deps({ me: 'callee', call: call({ status: 'answered' }) }))).status).toBe(200);
  });
  it('turns away anyone else, and calls that are over', async () => {
    expect((await handle(req({ call_id: ID }), deps({ me: 'stranger', call: call() }))).status).toBe(404);
    expect((await handle(req({ call_id: ID }), deps({ call: null }))).status).toBe(404);
    expect((await handle(req({ call_id: ID }), deps({ call: call({ status: 'ended' }) }))).status).toBe(409);
    expect((await handle(req({ call_id: ID }), deps({ dbError: true }))).status).toBe(503);
  });
});
