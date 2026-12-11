// A LiveKit access token: a signed ticket that lets one person into one room for a short while.
// Plain Web Crypto, no dependencies, so the same code runs in the Edge Function and in the tests.

export type TokenInput = {
  apiKey: string; apiSecret: string;
  identity: string;            // who is joining: their user id
  name?: string;               // shown to the other side, if the app wants to
  room: string;                // the call id
  ttlSeconds?: number;         // default 1 hour
  now?: number;                // seconds since 1970, for tests
};

const b64url = (bytes: Uint8Array): string => {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const text = (v: unknown) => b64url(new TextEncoder().encode(JSON.stringify(v)));

export async function liveKitToken(i: TokenInput): Promise<string> {
  const now = i.now ?? Math.floor(Date.now() / 1000);
  const header = text({ alg: 'HS256', typ: 'JWT' });
  const claims = text({
    iss: i.apiKey, sub: i.identity, nbf: now, exp: now + (i.ttlSeconds ?? 3600), ...(i.name ? { name: i.name } : {}),
    // Join this one room, speak and listen, and nothing else: no admin rights, no other rooms, no recording.
    video: { room: i.room, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: false },
  });
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(i.apiSecret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${header}.${claims}`)));
  return `${header}.${claims}.${b64url(sig)}`;
}
