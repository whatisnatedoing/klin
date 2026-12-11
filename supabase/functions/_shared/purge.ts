// The work of the daily purge, written against a small interface so it can be tested without a database or a network.
//
// Order matters and is the point of this file:
//   1. Remove a person's (or a space's) files through the Storage API. Deleting rows in storage.objects with SQL would
//      leave the files themselves behind, forever, so storage always goes first.
//   2. Only if that fully succeeded, delete the database records (the auth user, which cascades; or the space).
//   3. If any step fails, leave the records in place so tomorrow's run tries again, and carry on with the next one.
// Nothing here logs a name, an email or a path: counts only.

export const SHARED_BUCKETS = ['chat-media', 'memories', 'letter-media', 'plan-media'] as const;   // {space}/{person}/{file}
export const PERSONAL_BUCKETS = ['diary-media', 'avatars'] as const;                  // {person}/{file}

type Err = { message: string } | null;
export type Deps = {
  rpc: <T>(fn: string, args?: Record<string, unknown>) => Promise<{ data: T | null; error: Err }>;
  list: (bucket: string, prefix: string, offset: number, limit: number) =>
    Promise<{ data: { name: string; isFolder: boolean }[] | null; error: Err }>;
  remove: (bucket: string, paths: string[]) => Promise<{ error: Err }>;
  deleteAttachmentRows: (userId: string) => Promise<{ error: Err }>;
  deleteUser: (userId: string) => Promise<{ error: Err }>;
};

const PAGE = 100;

/** Every file under a folder, however deep. Folders show up in listings with no id; we walk into them. */
export async function collectFiles(deps: Deps, bucket: string, prefix: string): Promise<string[]> {
  const found: string[] = [];
  const walk = async (folder: string) => {
    for (let offset = 0; ; offset += PAGE) {
      const { data, error } = await deps.list(bucket, folder, offset, PAGE);
      if (error) throw new Error('list_failed');
      for (const entry of data ?? []) {
        const path = `${folder}/${entry.name}`;
        if (entry.isFolder) await walk(path); else found.push(path);
      }
      if ((data?.length ?? 0) < PAGE) break;
    }
  };
  await walk(prefix);
  return found;
}

export async function removeFolder(deps: Deps, bucket: string, prefix: string): Promise<number> {
  const files = await collectFiles(deps, bucket, prefix);
  for (let i = 0; i < files.length; i += PAGE) {
    const { error } = await deps.remove(bucket, files.slice(i, i + PAGE));
    if (error) throw new Error('remove_failed');
  }
  return files.length;
}

export type Tally = { due: number; done: number; failed: number; files: number };

export async function purgeAccounts(deps: Deps, limit: number): Promise<Tally> {
  const t: Tally = { due: 0, done: 0, failed: 0, files: 0 };
  const { data, error } = await deps.rpc<{ user_id: string; relationship_ids: string[] }[]>('accounts_due_for_purge');
  if (error) throw new Error('list_accounts_failed');
  const rows = data ?? [];
  t.due = rows.length;
  for (const row of rows.slice(0, limit)) {
    try {
      for (const rel of row.relationship_ids) {
        for (const b of SHARED_BUCKETS) t.files += await removeFolder(deps, b, `${rel}/${row.user_id}`);
      }
      for (const b of PERSONAL_BUCKETS) t.files += await removeFolder(deps, b, row.user_id);
      // Their messages stay for the partner until the space itself is purged, but a record that points at a file we just
      // deleted would only show a broken picture, so those records go with the files.
      const att = await deps.deleteAttachmentRows(row.user_id);
      if (att.error) throw new Error('attachments_failed');
      const del = await deps.deleteUser(row.user_id);
      if (del.error) throw new Error('delete_user_failed');
      t.done++;
    } catch (_) {
      t.failed++;
    }
  }
  return t;
}

export async function purgeSpaces(deps: Deps, limit: number): Promise<Tally> {
  const t: Tally = { due: 0, done: 0, failed: 0, files: 0 };
  const { data, error } = await deps.rpc<{ relationship_id: string }[]>('spaces_due_for_purge');
  if (error) throw new Error('list_spaces_failed');
  const rows = data ?? [];
  t.due = rows.length;
  for (const row of rows.slice(0, limit)) {
    try {
      for (const b of SHARED_BUCKETS) t.files += await removeFolder(deps, b, row.relationship_id);
      const res = await deps.rpc<boolean>('purge_space', { p_relationship_id: row.relationship_id });
      if (res.error) throw new Error('purge_space_failed');
      t.done++;
    } catch (_) {
      t.failed++;
    }
  }
  return t;
}

export type Summary = { accounts: Tally; spaces: Tally; invitations_expired: number; abandoned_spaces: number };

export async function runPurge(deps: Deps, limit = 25): Promise<Summary> {
  const expired = await deps.rpc<number>('expire_invitations');
  const abandoned = await deps.rpc<number>('purge_abandoned_spaces');
  return {
    accounts: await purgeAccounts(deps, limit),
    spaces: await purgeSpaces(deps, limit),
    invitations_expired: expired.data ?? 0,
    abandoned_spaces: abandoned.data ?? 0,
  };
}
