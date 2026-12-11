// Everything about turning stored messages into what the chat screen draws. Pure, so every rule has a test.
import { EDIT_WINDOW_MINUTES, MESSAGE_MAX, type MessageRow, type ReactionRow } from '@klin/types';
import { isMediaKind, mediaWord, type LocalMedia } from './media';

/** A message as the chat holds it: the stored row, plus (while it is still sending) a flag and the picture from the phone itself. */
export type Msg = MessageRow & { local?: 'sending' | 'failed'; localMedia?: LocalMedia; localVoice?: { uri: string; durationMs: number } };

/** Trims the ends but keeps line breaks inside. Null when there is nothing to send or it is too long. */
export function cleanBody(input: string): string | null {
  const v = input.replace(/\r\n/g, '\n').trim();
  if (v.length === 0 || Array.from(v).length > MESSAGE_MAX) return null;
  return v;
}

/** Sent messages in the order the server stored them, then anything still sending or failed in the order it was written. */
export function sortMessages(all: Msg[]): Msg[] {
  const sent = all.filter((m) => !m.local).sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
  const pending = all.filter((m) => m.local).sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
  return [...sent, ...pending];
}

/** The calendar day of a moment on the device's own clock, as YYYY-MM-DD. */
export function dayKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** "Today", "Yesterday", a weekday within the last week, otherwise the date (with the year only when it is not this year). */
export function dayLabel(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(d)) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return d.toLocaleDateString('en-GB', { weekday: 'long' });
  return d.toLocaleDateString('en-GB', d.getFullYear() === now.getFullYear() ? { day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long', year: 'numeric' });
}

export function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
}

export const GROUP_GAP_MS = 5 * 60_000;

export type Row =
  | { type: 'day'; key: string; label: string }
  | { type: 'message'; key: string; message: Msg; mine: boolean; groupStart: boolean; groupEnd: boolean };

/**
 * Rows for an upside-down list (newest first). A new day gets a separator above its first message; messages from the
 * same person within five minutes on the same day form a group, and only the last of a group shows its time.
 */
export function buildRows(sorted: Msg[], meId: string, now: Date = new Date()): Row[] {
  const out: Row[] = [];
  sorted.forEach((m, i) => {
    const prev = sorted[i - 1];
    const next = sorted[i + 1];
    const sameGroup = (a?: Msg, b?: Msg) =>
      !!a && !!b && a.sender_id === b.sender_id && dayKey(a.created_at) === dayKey(b.created_at)
      && Math.abs(new Date(b.created_at).getTime() - new Date(a.created_at).getTime()) <= GROUP_GAP_MS;
    if (!prev || dayKey(prev.created_at) !== dayKey(m.created_at)) out.push({ type: 'day', key: `day-${dayKey(m.created_at)}`, label: dayLabel(m.created_at, now) });
    out.push({ type: 'message', key: m.id, message: m, mine: m.sender_id === meId, groupStart: !sameGroup(prev, m), groupEnd: !sameGroup(m, next) });
  });
  // A separator belongs above its day's first message, which in a newest-first list means it comes after that message.
  // The loop above pushed it before the message in oldest-first order, so reversing the whole list puts it right.
  return out.reverse();
}

/** Your own messages can be edited for 15 minutes, only while they are text and not deleted. */
export function canEdit(m: Msg, meId: string, now: Date = new Date()): boolean {
  if (m.sender_id !== meId || m.deleted_at || m.local || m.kind !== 'text') return false;
  return now.getTime() - new Date(m.created_at).getTime() <= EDIT_WINDOW_MINUTES * 60_000;
}

/** The id of your latest message that your partner has read: at or before the message their read marker points at. */
export function seenMessageId(sorted: Msg[], meId: string, partnerReadId: string | null): string | null {
  if (!partnerReadId) return null;
  const marker = sorted.find((m) => m.id === partnerReadId);
  if (!marker) return null;
  const mine = sorted.filter((m) => m.sender_id === meId && !m.local && !m.deleted_at && m.created_at <= marker.created_at);
  return mine.length ? mine[mine.length - 1]!.id : null;
}

/** The newest message from your partner that you have not marked read, or null. */
export function unreadUpTo(sorted: Msg[], meId: string, myReadId: string | null): string | null {
  const readAt = myReadId ? sorted.find((m) => m.id === myReadId)?.created_at ?? null : null;
  const theirs = sorted.filter((m) => m.sender_id && m.sender_id !== meId && !m.local && (readAt === null || m.created_at > readAt));
  return theirs.length ? theirs[theirs.length - 1]!.id : null;
}

export type ReactionChip = { emoji: string; count: number; mine: boolean };
export function reactionChips(reactions: ReactionRow[], messageId: string, meId: string): ReactionChip[] {
  const by = new Map<string, ReactionChip>();
  for (const r of reactions) {
    if (r.message_id !== messageId) continue;
    const chip = by.get(r.emoji) ?? { emoji: r.emoji, count: 0, mine: false };
    chip.count += 1;
    if (r.user_id === meId) chip.mine = true;
    by.set(r.emoji, chip);
  }
  return [...by.values()];
}

/** A short preview of a message for the reply bar and the quote inside a bubble. */
export function preview(m: Msg | undefined): string {
  if (!m) return 'Message not available';
  if (m.deleted_at) return 'Message deleted';
  if (isMediaKind(m.kind)) return mediaWord(m.kind);
  if (m.kind === 'voice') return 'Voice note';
  const body = (m.body ?? '').replace(/\s+/g, ' ').trim();
  return Array.from(body).length > 90 ? `${Array.from(body).slice(0, 90).join('')}…` : body;
}
