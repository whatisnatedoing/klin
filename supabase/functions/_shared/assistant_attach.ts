// Reads the things a person chose to attach, as that person.
//
// The client is the caller's own (their JWT), so row level security decides what exists for them. Every query also asks for
// `author_id = the caller` and never uses the admin client: an attachment is the person's own writing, never their partner's, and a
// private item can only ever be reached by the person who wrote it. Anything not found for any reason is the same answer, "not found".
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Attachment, AttachmentRef } from './assistant.ts';

const joinParts = (...p: (string | null | undefined)[]): string => p.filter((x): x is string => !!x && x.trim() !== '').join('\n\n');

type Loader = (sb: SupabaseClient, me: string, id: string) => Promise<Attachment | null>;

const LOADERS: Record<AttachmentRef['kind'], Loader> = {
  diary_entry: async (sb, me, id) => {
    const { data, error } = await sb.from('diary_entries').select('title, body, entry_on').eq('id', id).eq('author_id', me).maybeSingle();
    if (error) throw new Error('attachment_lookup');
    return data ? { label: `Your diary entry, ${data.entry_on}`, text: joinParts(data.title, data.body) } : null;
  },
  memory: async (sb, me, id) => {
    const { data, error } = await sb.from('memories').select('title, caption, happened_on, place_name').eq('id', id).eq('author_id', me).maybeSingle();
    if (error) throw new Error('attachment_lookup');
    return data ? { label: `Your memory, ${data.happened_on}`, text: joinParts(data.title, data.caption, data.place_name ? `Place: ${data.place_name}` : null) } : null;
  },
  letter: async (sb, me, id) => {
    const { data, error } = await sb.from('letters').select('subject, body').eq('id', id).eq('author_id', me).maybeSingle();
    if (error) throw new Error('attachment_lookup');
    return data ? { label: 'A letter you wrote', text: joinParts(data.subject, data.body) } : null;
  },
};

/** Returns the attachments in order, or null if any of them is not the caller's (or does not exist). Throws only on a database error. */
export async function loadAttachments(sb: SupabaseClient, me: string, refs: AttachmentRef[]): Promise<Attachment[] | null> {
  const out: Attachment[] = [];
  for (const r of refs) {
    const a = await LOADERS[r.kind](sb, me, r.id);
    if (!a || a.text.trim() === '') return null;
    out.push(a);
  }
  return out;
}
