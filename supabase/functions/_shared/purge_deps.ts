import type { SupabaseClient } from '@supabase/supabase-js';
import type { Deps } from './purge.ts';

/** The real thing: the purge's interface, backed by a service-role client. */
export function depsFrom(admin: SupabaseClient): Deps {
  return {
    rpc: async (fn, args) => {
      const { data, error } = await admin.rpc(fn, args);
      return { data: data as never, error };
    },
    list: async (bucket, prefix, offset, limit) => {
      const { data, error } = await admin.storage.from(bucket).list(prefix, { limit, offset, sortBy: { column: 'name', order: 'asc' } });
      // Storage lists folders as entries without an id.
      return { data: data ? data.map((e) => ({ name: e.name, isFolder: e.id === null })) : null, error };
    },
    remove: async (bucket, paths) => ({ error: (await admin.storage.from(bucket).remove(paths)).error }),
    deleteAttachmentRows: async (userId) => ({ error: (await admin.from('message_attachments').delete().like('storage_path', `%/${userId}/%`)).error }),
    deleteUser: async (userId) => ({ error: (await admin.auth.admin.deleteUser(userId)).error }),
  };
}
