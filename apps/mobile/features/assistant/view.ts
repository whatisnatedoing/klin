// Pure helpers for the assistant screens: what each line of the chat is, and the short wording around it. Tested in tests/assistantView.test.ts.
import { MAX_ATTACHMENTS, MAX_MESSAGE_CHARS, remainingToday, withPending, type PendingRow } from './state';
import type { AiMessageRow, AiToday, AssistantAttachmentKind, AttachableItem, PendingMessage } from './types';

/** A reply that was never stored (the fixed safety message when nothing was counted), kept on screen only until the person leaves. */
export type LocalReply = { id: string; conversationId: string; body: string; at: number; /** What was asked, when that was not stored either. */ asked?: string };
export type ChatRow = AiMessageRow & { pending?: true; failed?: true };

export const KIND_LABEL: Record<AssistantAttachmentKind, string> = { diary_entry: 'Diary entry', memory: 'Memory', letter: 'Letter' };
export const KIND_PLURAL: Record<AssistantAttachmentKind, string> = { diary_entry: 'Diary entries', memory: 'Memories', letter: 'Letters' };
export const KIND_ORDER: AssistantAttachmentKind[] = ['diary_entry', 'memory', 'letter'];

/** Stored messages, then any unsaved replies for this chat, then the message waiting for its answer. Oldest first. */
export function chatRows(stored: AiMessageRow[], local: LocalReply[], pending: PendingMessage | null, conversationId: string | null): ChatRow[] {
  const extra: ChatRow[] = local.filter((l) => l.conversationId === conversationId).flatMap((l): ChatRow[] => [
    ...(l.asked ? [{ id: `${l.id}-ask`, conversation_id: l.conversationId, role: 'user' as const, body: l.asked, attached_context: null, created_at: new Date(l.at - 1).toISOString() }] : []),
    { id: l.id, conversation_id: l.conversationId, role: 'assistant', body: l.body, attached_context: null, created_at: new Date(l.at).toISOString() },
  ]);
  const base = [...stored, ...extra].sort((a, b) => a.created_at.localeCompare(b.created_at));
  return withPending(base, pending, conversationId) as (ChatRow | PendingRow)[];
}

/** The small pill on the band: "6 of 10 today". Empty until the numbers are known. */
export function todayPill(t: AiToday | null | undefined): string {
  if (!t || !t.enabled) return '';
  return `${remainingToday(t)} of ${t.daily_limit} today`;
}

/** Spoken version of the same. */
export function todayLabel(t: AiToday | null | undefined): string {
  if (!t || !t.enabled) return '';
  const n = remainingToday(t);
  return `${n} ${n === 1 ? 'message' : 'messages'} left today, out of ${t.daily_limit}`;
}

export const attachedCount = (n: number): string => (n === 1 ? '1 item attached' : `${n} items attached`);

/** Under the attach list: exactly what leaves the phone. */
export function sendLine(items: Pick<AttachableItem, 'label'>[]): string {
  if (items.length === 0) return 'Pick an item to share with this message.';
  return `This will be sent: ${items.map((i) => `“${i.label}”`).join(', ')}.`;
}

/** The items grouped by kind in a fixed order, skipping kinds with nothing in them. */
export function groupByKind(items: AttachableItem[]): { kind: AssistantAttachmentKind; title: string; items: AttachableItem[] }[] {
  return KIND_ORDER.map((kind) => ({ kind, title: KIND_PLURAL[kind], items: items.filter((i) => i.kind === kind) })).filter((g) => g.items.length > 0);
}

export const roomLeft = (n: number): number => Math.max(0, MAX_ATTACHMENTS - n);

/** Whether the send button should be live, and the reason it is not. */
export function canSend(text: string, opts: { sending: boolean; status: 'loading' | 'off' | 'ready' | 'used_up' }): boolean {
  if (opts.sending || opts.status !== 'ready') return false;
  const t = text.trim();
  return t.length > 0 && Array.from(t).length <= MAX_MESSAGE_CHARS;
}

/** The line next to the composer: what is left, or why nothing can be sent. */
export function composerNote(status: 'loading' | 'off' | 'ready' | 'used_up', t: AiToday | null | undefined): string {
  if (status === 'used_up') return 'You have used today’s messages. They come back tomorrow.';
  if (status === 'ready' && t && remainingToday(t) <= 3) return `${remainingToday(t)} ${remainingToday(t) === 1 ? 'message' : 'messages'} left today.`;
  return '';
}

/** What the delete button's confirmation says. */
export const DELETE_CHATS_TITLE = 'Delete all your assistant chats?';
export const DELETE_CHATS_BODY = 'Every conversation and message is deleted for good. It cannot be undone. Your diary, memories and letters are not touched.';
export const SWITCH_OFF_TITLE = 'Turn off the assistant?';
export const SWITCH_OFF_BODY = 'It stops straight away and this withdraws your agreement. Your chats stay until you delete them. You can turn it on again any time.';
export const ABOUT_LINES = [
  'Help finding the words: a message to your partner, a letter, a way to say something difficult.',
  'Only you can see this. Your partner never sees it, or that you use it. It reads only what you type here and what you choose to attach.',
  'It is an AI, so it can be wrong. It is not a therapist, counsellor or doctor, and it is not for emergencies.',
] as const;

/** The row in Profile. */
export function profileLine(t: AiToday | null | undefined, loaded: boolean): string {
  if (!loaded) return 'Help finding the words';
  if (!t || !t.enabled) return 'Off. Private to you when on.';
  return `On. ${remainingToday(t)} of ${t.daily_limit} messages left today`;
}
