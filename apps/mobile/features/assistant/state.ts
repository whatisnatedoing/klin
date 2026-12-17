// What the assistant screens say and allow. Pure, so every rule has a test (tests/assistantApp.test.ts).
//
// Privacy rules the app keeps, in code and by convention:
//   * What a person types or attaches goes to our own `assistant` function and nowhere else: no analytics events, no crash-report context,
//     no logs, no push notification text. Errors carry a code only.
//   * Nothing is attached unless the person picks that item for that message. Attachments are cleared after every send.
//   * Chats are read straight from the database when the screen opens; the app keeps no copy on the phone's storage.
import type { AiMessageRow, AiToday, AssistantAttachmentRef, AssistantErrorCode, AttachableItem, PendingMessage } from './types';

/** The wording the consent was given against. A new wording is a new version, which asks again. Keep in step with the privacy policy. */
export const ASSISTANT_CONSENT_VERSION = '2026-12-assistant-v1';

export const MAX_MESSAGE_CHARS = 4000;
export const MAX_ATTACHMENTS = 3;

export type AssistantStatus = 'loading' | 'off' | 'ready' | 'used_up';

/** Which screen state to show for the numbers the database gave. */
export function assistantStatus(t: AiToday | null | undefined): AssistantStatus {
  if (!t) return 'loading';
  if (!t.enabled) return 'off';
  return t.used >= t.daily_limit ? 'used_up' : 'ready';
}

export const remainingToday = (t: AiToday | null | undefined): number => (t ? Math.max(0, t.daily_limit - t.used) : 0);

/** "7 of 10 left today". */
export function leftText(t: AiToday | null | undefined): string {
  if (!t) return '';
  return `${remainingToday(t)} of ${t.daily_limit} left today`;
}

/** What can be sent: not blank, not too long (counted as people count characters, like the database). */
export function messageProblem(text: string): 'empty' | 'too_long' | null {
  const t = text.trim();
  if (!t) return 'empty';
  return Array.from(t).length > MAX_MESSAGE_CHARS ? 'too_long' : null;
}

/** Add one item to the message, if there is room and it is not already there. Returns the same list when nothing changes. */
export function addAttachment(list: AttachableItem[], item: AttachableItem): AttachableItem[] {
  if (list.length >= MAX_ATTACHMENTS || list.some((a) => a.kind === item.kind && a.id === item.id)) return list;
  return [...list, item];
}
export const removeAttachment = (list: AttachableItem[], item: Pick<AttachableItem, 'kind' | 'id'>): AttachableItem[] =>
  list.filter((a) => !(a.kind === item.kind && a.id === item.id));
export const toRefs = (list: AttachableItem[]): AssistantAttachmentRef[] => list.map(({ kind, id }) => ({ kind, id }));

/** The chat as shown: stored messages, then the one waiting for its reply (if it is not already stored). */
export function withPending(messages: AiMessageRow[], pending: PendingMessage | null, conversationId: string | null): (AiMessageRow | PendingRow)[] {
  if (!pending || pending.conversationId !== conversationId) return messages;
  return [...messages, { id: `pending-${pending.at}`, role: 'user', body: pending.body, pending: true, attached_context: pending.attachments.map((a) => ({ label: a.label, text: '' })), created_at: new Date(pending.at).toISOString(), conversation_id: pending.conversationId ?? '' }];
}
export type PendingRow = AiMessageRow & { pending: true };

/** Plain, kind wording for every way a send can fail. Never shows a raw message from the server. */
export function errorText(code: AssistantErrorCode | null | undefined): string {
  switch (code) {
    case 'assistant_off': return 'The assistant is switched off. You can turn it on in its settings.';
    case 'not_in_space': return 'The assistant is part of your space. It will be here once you are paired.';
    case 'limit_reached': return 'You have used today\'s messages. They come back tomorrow.';
    case 'slow_down': return 'That was a lot at once. Give it a minute and try again.';
    case 'busy': return 'The assistant is busy right now. Try again in a minute. That message was not counted.';
    case 'assistant_unavailable': return 'The assistant could not answer just now. That message was not counted. Try again in a moment.';
    case 'assistant_not_set_up': return 'The assistant is not available yet.';
    case 'attachment_not_found': return 'One of the things you attached could not be found. It may have been deleted. Remove it and try again.';
    case 'bad_attachment': case 'too_many_attachments': return `You can attach up to ${MAX_ATTACHMENTS} of your own diary entries, memories or letters.`;
    case 'message_empty': return 'Write a message first.';
    case 'message_too_long': return 'That message is too long. Shorten it a little and try again.';
    case 'not_signed_in': return 'Your session has ended. Sign in again to continue.';
    default: return 'That did not work, and nothing was counted. Check your connection and try again.';
  }
}

/** A short line to say what is and is not shared, for under the box where messages are typed. */
export const PRIVACY_LINE = 'Only you can see this chat. Your partner never can. The assistant sees only what you type here and anything you choose to attach.';
