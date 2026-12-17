import { supabase } from '@/lib/supabase';
import { ASSISTANT_CONSENT_VERSION } from './state';
import type { AiConversationRow, AiMessageRow, AiToday, AssistantAttachmentRef, AssistantErrorCode, AssistantReply, AttachableItem } from './types';

// Reads are plain selects: the tables allow a person to read only their own rows, and nobody can write them from the app. Writes happen
// in the `assistant` function, which takes the message, checks everything, and answers. Nothing here logs or reports what was said.

const CODES: readonly AssistantErrorCode[] = [
  'assistant_off', 'not_in_space', 'limit_reached', 'slow_down', 'busy', 'assistant_unavailable', 'assistant_not_set_up', 'attachment_not_found',
  'bad_attachment', 'too_many_attachments', 'message_empty', 'message_too_long', 'bad_request', 'not_found', 'not_signed_in', 'try_again',
];

export class AssistantError extends Error {
  /** A code only. The message is never anything the person wrote. */
  constructor(public readonly code: AssistantErrorCode) { super(code); this.name = 'AssistantError'; }
}

export async function fetchToday(): Promise<{ today: AiToday | null; error: unknown }> {
  const { data, error } = await supabase.rpc('ai_today');
  return { today: ((data ?? []) as AiToday[])[0] ?? null, error };
}

export async function fetchConversations(): Promise<{ rows: AiConversationRow[]; error: unknown }> {
  const { data, error } = await supabase.from('ai_conversations').select('id, title, created_at, updated_at').order('updated_at', { ascending: false }).limit(50);
  return { rows: (data ?? []) as AiConversationRow[], error };
}

export async function fetchMessages(conversationId: string): Promise<{ rows: AiMessageRow[]; error: unknown }> {
  const { data, error } = await supabase.from('ai_messages').select('id, conversation_id, role, body, attached_context, created_at')
    .eq('conversation_id', conversationId).order('created_at', { ascending: true }).limit(200);
  return { rows: (data ?? []) as AiMessageRow[], error };
}

/** Send one message. Throws AssistantError with a code. A reply with `safety: true` is the fixed safety message and is a success. */
export async function sendMessage(i: { conversationId: string | null; message: string; attachments: AssistantAttachmentRef[] }): Promise<AssistantReply> {
  const { data, error } = await supabase.functions.invoke('assistant', {
    body: { conversation_id: i.conversationId, message: i.message, attachments: i.attachments },
  });
  if (error) throw new AssistantError(await codeFrom(error));
  const d = data as (AssistantReply & { ok?: boolean }) | null;
  if (!d || d.ok !== true || !d.reply || typeof d.reply.body !== 'string') throw new AssistantError('failed');
  return { conversation_id: d.conversation_id, message_id: d.message_id, reply: d.reply, safety: d.safety === true, stored: d.stored !== false, remaining: Math.max(0, Number(d.remaining) || 0) };
}

/** The error code the function put in its response body, or `failed` (offline, or anything we did not plan for). */
async function codeFrom(error: unknown): Promise<AssistantErrorCode> {
  try {
    const res = (error as { context?: Response }).context;
    if (!res || typeof res.json !== 'function') return 'failed';
    const body = (await res.json()) as { error?: unknown };
    return (CODES as readonly string[]).includes(body?.error as string) ? (body.error as AssistantErrorCode) : 'failed';
  } catch { return 'failed'; }
}

/** Switch the assistant on: records agreement to the wording, which turns it on. */
export const giveAssistantConsent = () => supabase.rpc('record_consent', { p_kind: 'ai', p_version: ASSISTANT_CONSENT_VERSION });
/** Switch it off. The chats stay until the person deletes them. */
export const withdrawAssistantConsent = () => supabase.rpc('withdraw_consent', { p_kind: 'ai' });
/** Every conversation, and its messages, gone for good. */
export const deleteAllChats = () => supabase.rpc('delete_all_assistant_chats');

/** Things a person can choose to attach, newest first. Their own only: the author is asked for explicitly as well as by the database. */
export async function fetchAttachable(userId: string): Promise<{ items: AttachableItem[]; error: unknown }> {
  const [diary, memories, letters] = await Promise.all([
    supabase.from('diary_entries').select('id, title, entry_on').eq('author_id', userId).order('entry_on', { ascending: false }).limit(20),
    supabase.from('memories').select('id, title, happened_on').eq('author_id', userId).order('happened_on', { ascending: false }).limit(20),
    supabase.from('letters').select('id, subject, created_at').eq('author_id', userId).order('created_at', { ascending: false }).limit(20),
  ]);
  const error = diary.error ?? memories.error ?? letters.error;
  const items: AttachableItem[] = [
    ...((diary.data ?? []) as { id: string; title: string | null; entry_on: string }[]).map((r): AttachableItem => ({ kind: 'diary_entry', id: r.id, label: r.title?.trim() || 'Diary entry', detail: r.entry_on })),
    ...((memories.data ?? []) as { id: string; title: string | null; happened_on: string }[]).map((r): AttachableItem => ({ kind: 'memory', id: r.id, label: r.title?.trim() || 'Memory', detail: r.happened_on })),
    ...((letters.data ?? []) as { id: string; subject: string | null; created_at: string }[]).map((r): AttachableItem => ({ kind: 'letter', id: r.id, label: r.subject?.trim() || 'Letter', detail: r.created_at.slice(0, 10) })),
  ];
  return { items, error };
}
