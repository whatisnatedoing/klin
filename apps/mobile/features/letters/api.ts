import { supabase } from '@/lib/supabase';
import { isOccasion, type Letter, type Mark, type Occasion } from './state';

const COLS = 'id, author_id, recipient_id, subject, body, occasion, deliver_at, created_at';
const clean = (r: Letter): Letter => ({ ...r, occasion: isOccasion(r.occasion) ? r.occasion : null });

/** Every letter you can read: the ones you wrote, and the ones to you that have arrived. The database decides which; nothing is filtered here. */
export async function fetchLetters(): Promise<{ rows: Letter[]; error: unknown }> {
  const { data, error } = await supabase.from('letters').select(COLS).order('created_at', { ascending: false }).limit(300);
  return { rows: ((data ?? []) as Letter[]).map(clean), error };
}
export async function fetchLetter(id: string): Promise<{ row: Letter | null; error: unknown }> {
  const { data, error } = await supabase.from('letters').select(COLS).eq('id', id).maybeSingle();
  return { row: data ? clean(data as Letter) : null, error };
}
/** Your own opened and archived marks. Nobody else's: the author cannot see whether a letter was opened. */
export async function fetchMarks(): Promise<{ rows: Mark[]; error: unknown }> {
  const { data, error } = await supabase.from('letter_marks').select('letter_id, read_at, archived');
  return { rows: (data ?? []) as Mark[], error };
}

export type SaveLetter = { id: string | null; relationshipId: string; userId: string; recipientId: string; subject: string; body: string; occasion: Occasion | null };
export async function saveLetter(i: SaveLetter): Promise<{ id: string | null; error: unknown }> {
  const subject = i.subject.trim() || null;
  if (i.id) {
    const { error } = await supabase.from('letters').update({ subject, body: i.body.trim(), occasion: i.occasion }).eq('id', i.id);
    return { id: i.id, error };
  }
  const { data, error } = await supabase.from('letters')
    .insert({ relationship_id: i.relationshipId, author_id: i.userId, recipient_id: i.recipientId, subject, body: i.body.trim(), occasion: i.occasion }).select('id').single();
  return { id: (data as { id: string } | null)?.id ?? null, error };
}
export const deleteLetter = (id: string) => supabase.from('letters').delete().eq('id', id);
/** at = null seals it for now. The database clock decides, never this phone. */
export const sealLetter = (id: string, at: Date | null) => supabase.rpc('seal_letter', { p_letter: id, p_at: at ? at.toISOString() : null });
export const unsealLetter = (id: string) => supabase.rpc('unseal_letter', { p_letter: id });
export const markOpened = (letterId: string, userId: string) => supabase.from('letter_marks').upsert({ letter_id: letterId, user_id: userId, read_at: new Date().toISOString() }, { onConflict: 'letter_id,user_id' });
export const markArchived = (letterId: string, userId: string, archived: boolean) => supabase.from('letter_marks').upsert({ letter_id: letterId, user_id: userId, archived }, { onConflict: 'letter_id,user_id' });
