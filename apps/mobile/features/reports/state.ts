// Reporting something your partner sent or wrote. Pure rules, so every limit has a test; the sheet and the call to the database are in the other files.
//
// A report carries its own evidence: what you choose to send, shown to you in full before it goes. The limits here mirror private.report_evidence_ok in
// supabase/migrations/20261222000200_reports.sql, which is the real check; these only keep the app from sending something it knows would be refused.
import type { MessageRow } from '@klin/types';

export const REPORT_TEXT_MAX = 2000;
export const REPORT_NOTE_MAX = 500;
export const REPORT_MEDIA_MAX = 4;
/** The database refuses evidence over 8 KB. Counted a little under, because the stored form spells out a few extra spaces. */
export const REPORT_EVIDENCE_BYTES = 8000;

export type ReportReasonKey = 'threats_or_abuse' | 'harassment' | 'unwanted_sexual_content' | 'private_image_shared' | 'hate' | 'self_harm' | 'spam_or_scam' | 'other';
export type ReportKind = 'message' | 'memory' | 'diary_entry' | 'letter' | 'photo' | 'video' | 'other';
export type EvidenceMedia = { bucket: 'chat-media' | 'memories' | 'diary-media' | 'letter-media' | 'plan-media'; path: string; kind: 'image' | 'video' };
export type Evidence = { v: 1; text?: string; media?: EvidenceMedia[] };

/** The fixed list, in the order the database knows them. */
export const REPORT_REASONS: readonly { key: ReportReasonKey; label: string; hint: string }[] = [
  { key: 'threats_or_abuse', label: 'Threats or abuse', hint: 'Frightening, controlling or violent words or images.' },
  { key: 'harassment', label: 'Harassment', hint: 'Unwanted, repeated or cruel behaviour.' },
  { key: 'unwanted_sexual_content', label: 'Sexual content I did not want', hint: 'Explicit words or images sent without your say.' },
  { key: 'private_image_shared', label: 'A private image shared', hint: 'A picture of someone shared without their agreement.' },
  { key: 'hate', label: 'Hateful content', hint: 'Attacks on who someone is.' },
  { key: 'self_harm', label: 'Self-harm', hint: 'Content about hurting themselves, or someone at risk.' },
  { key: 'spam_or_scam', label: 'Spam or a scam', hint: 'Asking for money, or links that look wrong.' },
  { key: 'other', label: 'Something else', hint: 'Anything not covered above.' },
];

export function reasonLabel(key: string): string | null {
  return REPORT_REASONS.find((r) => r.key === key)?.label ?? null;
}

/** What is being reported, and exactly what would be sent about it. Built from the item the person chose, never from anything else in the space. */
export type ReportTarget = {
  relationshipId: string;
  kind: ReportKind;
  /** The id of the thing (a message, a memory, an entry, a letter, or one photo or video). */
  targetId: string;
  /** A short phrase for the sheet, such as "a message from Sam". */
  what: string;
  text: string | null;
  media: EvidenceMedia[];
};

const chars = (s: string) => Array.from(s);
const bytes = (s: string) => new TextEncoder().encode(s).length;

/** Line breaks tidied and the ends trimmed. Empty text is nothing. */
export function cleanText(input: string | null | undefined): string | null {
  const v = (input ?? '').replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return v.length === 0 ? null : v;
}

/** The evidence for a target, with the text cut so the whole thing fits what the database accepts. `cut` says whether any of the text was left out. */
export function buildEvidence(t: Pick<ReportTarget, 'text' | 'media'>): { evidence: Evidence; cut: boolean } {
  const media = t.media.slice(0, REPORT_MEDIA_MAX);
  const full = chars(cleanText(t.text) ?? '');
  const make = (n: number): Evidence => {
    const e: Evidence = { v: 1 };
    const text = full.slice(0, n).join('').trimEnd();
    if (text) e.text = text;
    if (media.length) e.media = media.map((m) => ({ bucket: m.bucket, path: m.path, kind: m.kind }));
    return e;
  };
  const fits = (n: number) => bytes(JSON.stringify(make(n))) <= REPORT_EVIDENCE_BYTES;
  let n = Math.min(full.length, REPORT_TEXT_MAX);
  if (!fits(n)) {
    let lo = 0, hi = n;   // the largest count that fits
    while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); if (fits(mid)) lo = mid; else hi = mid - 1; }
    n = lo;
  }
  return { evidence: make(n), cut: n < full.length };
}

/** A report needs something to show: words or a file. */
export function hasEvidence(e: Evidence): boolean {
  return !!e.text || (e.media?.length ?? 0) > 0;
}

export type Preview = { excerpt: string | null; cut: boolean; photos: number; videos: number; mediaLine: string | null; empty: boolean };

/** What the sheet shows under "What will be sent". */
export function previewOf(t: Pick<ReportTarget, 'text' | 'media'>): Preview {
  const { evidence, cut } = buildEvidence(t);
  const photos = (evidence.media ?? []).filter((m) => m.kind === 'image').length;
  const videos = (evidence.media ?? []).filter((m) => m.kind === 'video').length;
  const parts = [photos ? (photos === 1 ? '1 photo' : `${photos} photos`) : null, videos ? (videos === 1 ? '1 video' : `${videos} videos`) : null].filter(Boolean);
  return { excerpt: evidence.text ?? null, cut, photos, videos, mediaLine: parts.length ? parts.join(' and ') : null, empty: !hasEvidence(evidence) };
}

export function noteProblem(note: string): string | null {
  return chars(note.trim()).length > REPORT_NOTE_MAX ? `The note can be up to ${REPORT_NOTE_MAX} characters.` : null;
}

/** The note to send, or null for none. */
export function cleanNote(note: string): string | null {
  const v = note.trim();
  return v.length === 0 ? null : v;
}

export type Outcome = { state: 'sent' } | { state: 'already' } | { state: 'limit' } | { state: 'failed' };

/** Reads what create_report returned. A repeat of a report that is still open counts as done: it is already with us. */
export function outcomeOf(data: unknown): Outcome {
  const r = data as { ok?: boolean; reason?: string; deduped?: boolean } | null;
  if (r && r.ok === true) return r.deduped ? { state: 'already' } : { state: 'sent' };
  if (r && r.ok === false && r.reason === 'rate_limited') return { state: 'limit' };
  return { state: 'failed' };
}

export const LIMIT_TEXT = 'You have sent several reports today. Please try again tomorrow.';

// Where the Report action is offered -----------------------------------------------------------------------------------------------------------

/** A message from your partner that is still there. Not your own, not a system line, not one still sending. */
export function canReportMessage(m: Pick<MessageRow, 'sender_id' | 'deleted_at' | 'kind'> & { local?: string }, meId: string): boolean {
  return !!m.sender_id && m.sender_id !== meId && !m.deleted_at && !m.local && m.kind !== 'system';
}

type MessageForReport = Pick<MessageRow, 'id' | 'kind' | 'body'> & { message_attachments?: { id: string; storage_path: string; mime_type: string }[] };

/** One message: a photo or video message is reported as that file; a voice note as a message with a line saying so (the recording is not sent). */
export function messageTarget(m: MessageForReport, relationshipId: string, from: string): ReportTarget {
  const file = m.message_attachments?.[0];
  if ((m.kind === 'image' || m.kind === 'video') && file) {
    const video = m.kind === 'video' || file.mime_type.startsWith('video/');
    return { relationshipId, kind: video ? 'video' : 'photo', targetId: file.id, what: `${video ? 'a video' : 'a photo'} from ${from}`, text: m.body, media: [{ bucket: 'chat-media', path: file.storage_path, kind: video ? 'video' : 'image' }] };
  }
  return { relationshipId, kind: 'message', targetId: m.id, what: `a message from ${from}`, text: m.kind === 'voice' ? 'A voice note. The recording is not included in a report.' : m.body, media: [] };
}

export function memoryTarget(
  m: { id: string; title: string | null; caption: string | null; place_name: string | null; media: { storage_path: string; kind: 'image' | 'video' }[] },
  relationshipId: string, partnerId: string, from: string,
): ReportTarget {
  const text = [m.title, m.caption, m.place_name ? `Place: ${m.place_name}` : null].filter((x) => x && x.trim()).join('\n\n');
  // Only files the partner added: the second part of the path is who uploaded it.
  const theirs = m.media.filter((x) => x.storage_path.split('/')[1] === partnerId).slice(0, REPORT_MEDIA_MAX);
  return { relationshipId, kind: 'memory', targetId: m.id, what: `a memory kept by ${from}`, text, media: theirs.map((x) => ({ bucket: 'memories' as const, path: x.storage_path, kind: x.kind })) };
}

export function diaryTarget(e: { id: string; title: string | null; body: string }, relationshipId: string, from: string): ReportTarget {
  return { relationshipId, kind: 'diary_entry', targetId: e.id, what: `a diary entry shared by ${from}`, text: [e.title, e.body].filter((x) => x && x.trim()).join('\n\n'), media: [] };
}

export function letterTarget(l: { id: string; subject: string | null; body: string }, relationshipId: string, from: string): ReportTarget {
  return { relationshipId, kind: 'letter', targetId: l.id, what: `a letter from ${from}`, text: [l.subject, l.body].filter((x) => x && x.trim()).join('\n\n'), media: [] };
}

/** One photo on a diary entry, a bucket list item or a letter. */
export function stripPhotoTarget(row: { id: string; storage_path: string }, bucket: 'diary-media' | 'plan-media' | 'letter-media', relationshipId: string, from: string): ReportTarget {
  return { relationshipId, kind: 'photo', targetId: row.id, what: `a photo from ${from}`, text: null, media: [{ bucket, path: row.storage_path, kind: 'image' }] };
}
