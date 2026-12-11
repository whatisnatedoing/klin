import { deepStrictEqual } from 'node:assert';
import { handle } from '../send-push/handler.ts';
import type { Deps } from '../_shared/push.ts';

const assertEquals = (actual: unknown, expected: unknown) => deepStrictEqual(actual, expected);

/** Dependencies that find nothing to do, and count how often the sender was started. */
function idle() {
  let started = 0;
  const deps = (): Deps => {
    started++;
    return {
      now: () => new Date('2026-12-05T12:00:00Z'), candidates: async () => [], preview: async () => false, queue: async () => false, claim: async () => [],
      devices: async () => [], send: async () => [], markSent: async () => {}, markFailed: async () => {}, disable: async () => {},
      awaitingReceipts: async () => [], receipts: async () => ({}), markChecked: async () => {},
    };
  };
  return { deps, started: () => started };
}
const post = (auth?: string, method = 'POST') => new Request('https://x.test/send-push', { method, headers: auth ? { Authorization: auth } : {} });

Deno.test('send-push refuses everything when no secret is configured', async () => {
  const f = idle();
  const res = await handle(post('Bearer anything'), undefined, f.deps);
  assertEquals(res.status, 500);
  assertEquals(f.started(), 0);
});

Deno.test('send-push refuses a missing or wrong secret, and anything but POST', async () => {
  const f = idle();
  assertEquals((await handle(post(), 's3cret', f.deps)).status, 401);
  assertEquals((await handle(post('Bearer nope'), 's3cret', f.deps)).status, 401);
  assertEquals((await handle(post('Bearer s3cret', 'GET'), 's3cret', f.deps)).status, 405);
  assertEquals(f.started(), 0);
});

Deno.test('send-push runs with the right secret and returns counts only', async () => {
  const f = idle();
  const res = await handle(post('Bearer s3cret'), 's3cret', f.deps);
  assertEquals(res.status, 200);
  assertEquals(await res.json(), { ok: true, queued: 0, sent: 0, delivered_to: 0, failed: 0, dead_tokens: 0, receipts_checked: 0 });
});
