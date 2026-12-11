import type { AttachmentRow, ConversationMemberRow, MessageRow, ReactionRow } from '@klin/types';
import { supabase } from '@/lib/supabase';

export const PAGE = 40;
export const MEDIA_BUCKET = 'chat-media';
const COLS = 'id, conversation_id, relationship_id, sender_id, client_id, kind, body, reply_to_id, edited_at, deleted_at, created_at, message_attachments ( id, storage_path, mime_type, width, height, duration_ms, thumb_path )';

export async function fetchConversationId(relationshipId: string) {
  const { data, error } = await supabase.from('conversations').select('id').eq('relationship_id', relationshipId).maybeSingle();
  return { id: (data as { id: string } | null)?.id ?? null, error };
}

/** Up to one page of messages ending just before `before` (or the latest page), oldest first. */
export async function fetchMessages(conversationId: string, before?: string) {
  let q = supabase.from('messages').select(COLS).eq('conversation_id', conversationId).order('created_at', { ascending: false }).limit(PAGE);
  if (before) q = q.lt('created_at', before);
  const { data, error } = await q;
  const rows = ((data ?? []) as MessageRow[]).slice().reverse();
  return { rows, hasMore: (data ?? []).length === PAGE, error };
}

export async function fetchReactions(messageIds: string[]) {
  if (messageIds.length === 0) return { rows: [] as ReactionRow[], error: null };
  const { data, error } = await supabase.from('message_reactions').select('message_id, user_id, emoji').in('message_id', messageIds);
  return { rows: (data ?? []) as ReactionRow[], error };
}

export async function fetchReadMarkers(conversationId: string) {
  const { data, error } = await supabase.from('conversation_members').select('conversation_id, user_id, last_read_message_id').eq('conversation_id', conversationId);
  return { rows: (data ?? []) as ConversationMemberRow[], error };
}

/** The id doubles as the client id: sending the same message twice stores it once, so a retry is always safe. */
export async function sendMessage(m: { id: string; conversationId: string; relationshipId: string; senderId: string; body: string; replyToId: string | null }) {
  const { data, error } = await supabase.from('messages').insert({
    id: m.id, conversation_id: m.conversationId, relationship_id: m.relationshipId, sender_id: m.senderId, client_id: m.id, kind: 'text', body: m.body, reply_to_id: m.replyToId,
  }).select(COLS).single();
  // 23505 means an earlier try already got through: that is success, and the live update or the next load brings the row.
  const duplicate = (error as { code?: string } | null)?.code === '23505';
  return { row: (data as MessageRow | null) ?? null, error: duplicate ? null : error, duplicate };
}

/** One message with its files, for when a live update arrives without them. */
export async function fetchMessage(id: string) {
  const { data, error } = await supabase.from('messages').select(COLS).eq('id', id).maybeSingle();
  return { row: (data as unknown as MessageRow | null) ?? null, error };
}

export type UploadedMedia = { storage_path: string; thumb_path: string | null; mime_type: string; size_bytes: number; width: number | null; height: number | null; duration_ms: number | null };

/** Stores the message and its file in one step, so your partner never sees a message with nothing in it. The id makes a retry safe. */
export async function sendMedia(m: { id: string; relationshipId: string; kind: 'image' | 'video'; replyToId: string | null; media: UploadedMedia }) {
  const { error } = await supabase.rpc('send_media_message', {
    p_id: m.id, p_relationship: m.relationshipId, p_kind: m.kind, p_reply_to: m.replyToId,
    p_storage_path: m.media.storage_path, p_mime_type: m.media.mime_type, p_size_bytes: m.media.size_bytes,
    p_width: m.media.width, p_height: m.media.height, p_duration_ms: m.media.duration_ms, p_thumb_path: m.media.thumb_path,
  });
  if (error) return { row: null as MessageRow | null, error };
  const { row, error: e2 } = await fetchMessage(m.id);
  return { row, error: e2 };
}

/** Stores a voice note and its message in one step. The id makes a retry safe. */
export async function sendVoice(v: { id: string; relationshipId: string; replyToId: string | null; path: string; sizeBytes: number; durationMs: number }) {
  const { error } = await supabase.rpc('send_voice_message', {
    p_id: v.id, p_relationship: v.relationshipId, p_reply_to: v.replyToId,
    p_storage_path: v.path, p_mime_type: 'audio/mp4', p_size_bytes: v.sizeBytes, p_duration_ms: v.durationMs,
  });
  if (error) return { row: null as MessageRow | null, error };
  const { row, error: e2 } = await fetchMessage(v.id);
  return { row, error: e2 };
}

/** Short-lived link to one private file. Storage rules decide who may ask. */
export async function signedUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from(MEDIA_BUCKET).createSignedUrl(path, 3600);
  return error || !data ? null : data.signedUrl;
}

/** Takes the files off storage once a message is deleted. Best effort: the message is already gone for both of you. */
export async function removeFiles(files: AttachmentRow[] | undefined) {
  const paths = (files ?? []).flatMap((a) => [a.storage_path, a.thumb_path]).filter((p): p is string => !!p);
  if (paths.length === 0) return;
  await supabase.storage.from(MEDIA_BUCKET).remove(paths);
}

export async function editMessage(id: string, body: string) {
  const { data, error } = await supabase.from('messages').update({ body }).eq('id', id).select(COLS).single();
  return { row: (data as MessageRow | null) ?? null, error };
}

/** Deleting blanks the text and removes attachments at once; the row stays as a tombstone. */
export async function deleteMessage(id: string) {
  const { data, error } = await supabase.from('messages').update({ deleted_at: new Date().toISOString() }).eq('id', id).select(COLS).single();
  return { row: (data as MessageRow | null) ?? null, error };
}

export async function addReaction(r: { messageId: string; relationshipId: string; userId: string; emoji: string }) {
  const { error } = await supabase.from('message_reactions').insert({ message_id: r.messageId, relationship_id: r.relationshipId, user_id: r.userId, emoji: r.emoji });
  return { error: (error as { code?: string } | null)?.code === '23505' ? null : error };
}

export async function removeReaction(r: { messageId: string; userId: string; emoji: string }) {
  const { error } = await supabase.from('message_reactions').delete().eq('message_id', r.messageId).eq('user_id', r.userId).eq('emoji', r.emoji);
  return { error };
}

export async function markRead(conversationId: string, userId: string, messageId: string) {
  const { error } = await supabase.from('conversation_members').update({ last_read_message_id: messageId, last_read_at: new Date().toISOString() }).eq('conversation_id', conversationId).eq('user_id', userId);
  return { error };
}
