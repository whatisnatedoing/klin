import { deepStrictEqual } from 'node:assert';

// node:assert ships with Deno, so the tests need nothing from the network.
const assertEquals = (actual: unknown, expected: unknown) => deepStrictEqual(actual, expected);
import { collectFiles, purgeAccounts, purgeSpaces, runPurge, type Deps } from '../_shared/purge.ts';
import { handle as purgeHandler } from '../purge-deleted/handler.ts';
import { handle as deleteHandler } from '../delete-account/handler.ts';

/** An in-memory stand-in for storage and the database, which records what was removed and in what order. */
function fake(opts: { files?: Record<string, string[]>; accounts?: { user_id: string; relationship_ids: string[] }[]; spaces?: string[]; failRemoveIn?: string } = {}) {
  const files = structuredClone(opts.files ?? {});           // bucket -> full paths
  const log: string[] = [];
  const deps: Deps = {
    rpc: (fn, args) => {
      log.push(`rpc:${fn}`);
      if (fn === 'accounts_due_for_purge') return Promise.resolve({ data: (opts.accounts ?? []) as never, error: null });
      if (fn === 'spaces_due_for_purge') return Promise.resolve({ data: (opts.spaces ?? []).map((relationship_id) => ({ relationship_id })) as never, error: null });
      if (fn === 'purge_space') return Promise.resolve({ data: true as never, error: null });
      void args;
      return Promise.resolve({ data: 0 as never, error: null });
    },
    list: (bucket, prefix, offset, limit) => {
      const under = (files[bucket] ?? []).filter((p) => p.startsWith(prefix + '/'));
      const names = new Map<string, boolean>();
      for (const p of under) {
        const rest = p.slice(prefix.length + 1).split('/');
        names.set(rest[0], rest.length > 1);
      }
      const all = [...names].sort().map(([name, isFolder]) => ({ name, isFolder }));
      return Promise.resolve({ data: all.slice(offset, offset + limit), error: null });
    },
    remove: (bucket, paths) => {
      if (bucket === opts.failRemoveIn) return Promise.resolve({ error: { message: 'boom' } });
      files[bucket] = (files[bucket] ?? []).filter((p) => !paths.includes(p));
      log.push(`remove:${bucket}:${paths.length}`);
      return Promise.resolve({ error: null });
    },
    deleteAttachmentRows: (u) => { log.push(`attachments:${u}`); return Promise.resolve({ error: null }); },
    deleteUser: (u) => { log.push(`deleteUser:${u}`); return Promise.resolve({ error: null }); },
  };
  return { deps, files, log };
}

Deno.test('collectFiles walks nested folders and pages through long listings', async () => {
  const many = Array.from({ length: 250 }, (_, i) => `rel/u/f${String(i).padStart(3, '0')}.jpg`);
  const { deps } = fake({ files: { 'chat-media': [...many, 'rel/u/sub/deep.jpg'] } });
  assertEquals((await collectFiles(deps, 'chat-media', 'rel/u')).length, 251);
});

Deno.test('an account is purged files-first, then attachments, then the user', async () => {
  const { deps, files, log } = fake({
    accounts: [{ user_id: 'u1', relationship_ids: ['r1'] }],
    files: { 'chat-media': ['r1/u1/a.jpg', 'r1/u2/theirs.jpg'], 'diary-media': ['u1/d.jpg'], avatars: ['u1/me.jpg', 'u2/me.jpg'] },
  });
  const t = await purgeAccounts(deps, 25);
  assertEquals(t, { due: 1, done: 1, failed: 0, files: 3 });
  assertEquals(files['chat-media'], ['r1/u2/theirs.jpg']);       // the partner's file in the same space is untouched
  assertEquals(files.avatars, ['u2/me.jpg']);
  assertEquals(log.at(-1), 'deleteUser:u1');
  assertEquals(log.at(-2), 'attachments:u1');
  assertEquals(log.findIndex((l) => l.startsWith('remove:')) < log.indexOf('deleteUser:u1'), true);
});

Deno.test('if files cannot be removed, the account is kept for tomorrow', async () => {
  const { deps, log } = fake({
    accounts: [{ user_id: 'u1', relationship_ids: ['r1'] }, { user_id: 'u2', relationship_ids: [] }],
    files: { 'chat-media': ['r1/u1/a.jpg'], 'diary-media': ['u2/d.jpg'] },
    failRemoveIn: 'chat-media',
  });
  const t = await purgeAccounts(deps, 25);
  assertEquals([t.done, t.failed], [1, 1]);
  assertEquals(log.includes('deleteUser:u1'), false);              // never delete the record while its files remain
  assertEquals(log.includes('deleteUser:u2'), true);               // and one failure does not stop the others
});

Deno.test('the per-run limit is respected and the rest is reported as still due', async () => {
  const accounts = Array.from({ length: 5 }, (_, i) => ({ user_id: `u${i}`, relationship_ids: [] }));
  const { deps } = fake({ accounts });
  const t = await purgeAccounts(deps, 2);
  assertEquals([t.due, t.done], [5, 2]);
});

Deno.test('a lapsed space loses its files and then itself', async () => {
  const { deps, files, log } = fake({ spaces: ['r1'], files: { 'chat-media': ['r1/u1/a.jpg', 'r2/u3/keep.jpg'], memories: ['r1/u2/m.jpg'] } });
  const t = await purgeSpaces(deps, 25);
  assertEquals([t.done, t.files], [1, 2]);
  assertEquals(files['chat-media'], ['r2/u3/keep.jpg']);
  assertEquals(log.at(-1), 'rpc:purge_space');
});

Deno.test('runPurge reports counts only', async () => {
  const { deps } = fake({ accounts: [{ user_id: 'secret-user', relationship_ids: [] }] });
  const s = await runPurge(deps);
  assertEquals(JSON.stringify(s).includes('secret-user'), false);
});

Deno.test('purge-deleted refuses without the secret, with a wrong one, and when none is configured', async () => {
  const { deps } = fake();
  const call = (auth: string | null, secret: string | undefined, method = 'POST') =>
    purgeHandler(new Request('http://x/', { method, headers: auth ? { Authorization: auth } : {} }), secret, () => deps);
  assertEquals((await call(null, 's3cret')).status, 401);
  assertEquals((await call('Bearer nope', 's3cret')).status, 401);
  assertEquals((await call('Bearer s3cret', undefined)).status, 500);
  assertEquals((await call('Bearer s3cret', 's3cret', 'GET')).status, 405);
  const ok = await call('Bearer s3cret', 's3cret');
  assertEquals(ok.status, 200);
  assertEquals((await ok.json()).ok, true);
});

Deno.test('delete-account passes known codes through, hides the rest, and signs the person out', async () => {
  const mk = (rpc: { data?: unknown; error?: { message: string; code?: string } | null }, signOut = { error: null as null | { status: number } }) => ({
    user: () => ({ rpc: () => Promise.resolve({ data: rpc.data ?? null, error: rpc.error ?? null }) }) as never,
    admin: () => ({ auth: { admin: { signOut: () => Promise.resolve(signOut) } } }) as never,
  });
  const req = (auth?: string) => new Request('http://x/', { method: 'POST', headers: auth ? { Authorization: auth } : {} });

  assertEquals((await deleteHandler(req(), mk({}))).status, 401);
  const reauth = await deleteHandler(req('Bearer t'), mk({ error: { message: 'reauth_required' } }));
  assertEquals([reauth.status, (await reauth.json()).error], [403, 'reauth_required']);
  const odd = await deleteHandler(req('Bearer t'), mk({ error: { message: 'relation "x" does not exist', code: '42P01' } }));
  assertEquals([odd.status, JSON.stringify(await odd.json()).includes('relation')], [500, false]);
  const good = await deleteHandler(req('Bearer t'), mk({ data: { ok: true, scheduled_for: '2026-12-06T00:00:00Z' } }));
  assertEquals([good.status, (await good.json()).signed_out], [200, true]);
  const stuck = await deleteHandler(req('Bearer t'), mk({ data: { ok: true, scheduled_for: 'x' } }, { error: { status: 500 } }));
  assertEquals([stuck.status, (await stuck.json()).signed_out], [200, false]);   // deletion is still reported as recorded
});
