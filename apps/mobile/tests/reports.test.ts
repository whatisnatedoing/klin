import { describe, expect, it } from 'vitest';
import { dbMessage } from '../lib/errors';
import {
  buildEvidence, canReportMessage, cleanNote, diaryTarget, hasEvidence, letterTarget, memoryTarget, messageTarget, noteProblem, outcomeOf, previewOf, reasonLabel,
  REPORT_EVIDENCE_BYTES, REPORT_MEDIA_MAX, REPORT_NOTE_MAX, REPORT_REASONS, REPORT_TEXT_MAX, stripPhotoTarget,
} from '../features/reports/state';

const media = (n: number) => Array.from({ length: n }, (_, i) => ({ bucket: 'memories' as const, path: `space/them/file-${i}.jpg`, kind: 'image' as const }));
const bytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)).length;

describe('report reasons', () => {
  it('are the fixed list the database accepts, each once, with plain labels', () => {
    expect(REPORT_REASONS.map((r) => r.key)).toEqual(['threats_or_abuse', 'harassment', 'unwanted_sexual_content', 'private_image_shared', 'hate', 'self_harm', 'spam_or_scam', 'other']);
    expect(new Set(REPORT_REASONS.map((r) => r.label)).size).toBe(REPORT_REASONS.length);
    expect(reasonLabel('harassment')).toBe('Harassment');
    expect(reasonLabel('being_rude')).toBeNull();
  });
});

describe('building evidence', () => {
  it('holds version 1, the text, and the files, and nothing else', () => {
    const { evidence, cut } = buildEvidence({ text: '  you are rubbish \r\n', media: media(1) });
    expect(evidence).toEqual({ v: 1, text: 'you are rubbish', media: [{ bucket: 'memories', path: 'space/them/file-0.jpg', kind: 'image' }] });
    expect(cut).toBe(false);
  });
  it('leaves out an empty text and an empty file list', () => {
    expect(buildEvidence({ text: '   ', media: [] }).evidence).toEqual({ v: 1 });
    expect(hasEvidence({ v: 1 })).toBe(false);
    expect(hasEvidence({ v: 1, text: 'x' })).toBe(true);
    expect(hasEvidence({ v: 1, media: media(1) })).toBe(true);
  });
  it('cuts the text to 2,000 characters and says so', () => {
    const r = buildEvidence({ text: 'a'.repeat(2500), media: [] });
    expect(Array.from(r.evidence.text ?? '').length).toBe(REPORT_TEXT_MAX);
    expect(r.cut).toBe(true);
  });
  it('counts a character as a character, not as UTF-16 units', () => {
    const r = buildEvidence({ text: '😀'.repeat(300), media: [] });
    expect(Array.from(r.evidence.text ?? '').length).toBe(300);
    expect(r.cut).toBe(false);
  });
  it('keeps the whole thing inside 8 KB even when every character is four bytes', () => {
    const r = buildEvidence({ text: '😀'.repeat(2000), media: media(4) });
    expect(bytes(r.evidence)).toBeLessThanOrEqual(REPORT_EVIDENCE_BYTES);
    expect(r.cut).toBe(true);
    expect(r.evidence.media).toHaveLength(4);
    expect(Array.from(r.evidence.text ?? '').length).toBeGreaterThan(1000);
  });
  it('sends at most four files', () => {
    expect(buildEvidence({ text: 'x', media: media(7) }).evidence.media).toHaveLength(REPORT_MEDIA_MAX);
  });
});

describe('the preview', () => {
  it('shows the excerpt and counts photos and videos in words', () => {
    const p = previewOf({ text: 'hello', media: [...media(2), { bucket: 'memories', path: 'a/b/c.mp4', kind: 'video' }] });
    expect(p).toMatchObject({ excerpt: 'hello', photos: 2, videos: 1, mediaLine: '2 photos and 1 video', empty: false });
    expect(previewOf({ text: null, media: media(1) }).mediaLine).toBe('1 photo');
  });
  it('is empty when there is nothing to send', () => {
    expect(previewOf({ text: ' ', media: [] }).empty).toBe(true);
  });
});

describe('the note', () => {
  it('is optional, trimmed, and up to 500 characters', () => {
    expect(cleanNote('   ')).toBeNull();
    expect(cleanNote(' it keeps happening ')).toBe('it keeps happening');
    expect(noteProblem('x'.repeat(REPORT_NOTE_MAX))).toBeNull();
    expect(noteProblem('x'.repeat(REPORT_NOTE_MAX + 1))).toMatch(/500/);
  });
});

describe('what came back', () => {
  it('reads sent, already open, and over the daily limit', () => {
    expect(outcomeOf({ ok: true, id: 'a', deduped: false })).toEqual({ state: 'sent' });
    expect(outcomeOf({ ok: true, id: 'a', deduped: true })).toEqual({ state: 'already' });
    expect(outcomeOf({ ok: false, reason: 'rate_limited' })).toEqual({ state: 'limit' });
    expect(outcomeOf(null)).toEqual({ state: 'failed' });
    expect(outcomeOf({ ok: false, reason: 'other' })).toEqual({ state: 'failed' });
  });
  it('has friendly copy for the database errors a report can meet', () => {
    expect(dbMessage({ message: 'rate_limited' })).toMatch(/several reports/);
    expect(dbMessage({ message: 'invalid_evidence' })).toMatch(/could not be attached/);
    expect(dbMessage({ message: 'not_found' })).toMatch(/could not be found/);
  });
});

describe('where Report is offered', () => {
  const base = { sender_id: 'them', deleted_at: null, kind: 'text' as const };
  it('only on your partner’s own, standing messages', () => {
    expect(canReportMessage(base, 'me')).toBe(true);
    expect(canReportMessage({ ...base, sender_id: 'me' }, 'me')).toBe(false);
    expect(canReportMessage({ ...base, deleted_at: '2026-12-01' }, 'me')).toBe(false);
    expect(canReportMessage({ ...base, kind: 'system' }, 'me')).toBe(false);
    expect(canReportMessage({ ...base, sender_id: null }, 'me')).toBe(false);
    expect(canReportMessage({ ...base, local: 'sending' }, 'me')).toBe(false);
  });
  it('reports a text message as a message, with its words', () => {
    const t = messageTarget({ id: 'm1', kind: 'text', body: 'hi' }, 'r1', 'Sam');
    expect(t).toMatchObject({ kind: 'message', targetId: 'm1', text: 'hi', media: [], what: 'a message from Sam' });
  });
  it('reports a photo or video message as that file, by the id of the file', () => {
    const f = { id: 'a1', storage_path: 'r1/them/x.jpg', mime_type: 'image/jpeg' };
    expect(messageTarget({ id: 'm1', kind: 'image', body: null, message_attachments: [f] }, 'r1', 'Sam')).toMatchObject({ kind: 'photo', targetId: 'a1', media: [{ bucket: 'chat-media', path: 'r1/them/x.jpg', kind: 'image' }] });
    expect(messageTarget({ id: 'm2', kind: 'video', body: null, message_attachments: [{ ...f, mime_type: 'video/mp4', storage_path: 'r1/them/y.mp4' }] }, 'r1', 'Sam')).toMatchObject({ kind: 'video', media: [{ kind: 'video' }] });
  });
  it('says plainly that a voice note’s recording is not sent', () => {
    expect(messageTarget({ id: 'm3', kind: 'voice', body: null }, 'r1', 'Sam').text).toMatch(/not included/);
  });
  it('sends only the files your partner added to a memory', () => {
    const t = memoryTarget({ id: 'k', title: 'Lagos', caption: 'A day out', place_name: null, media: [
      { storage_path: 'r1/them/a.jpg', kind: 'image' }, { storage_path: 'r1/me/b.jpg', kind: 'image' }, { storage_path: 'r1/them/c.mp4', kind: 'video' },
    ] }, 'r1', 'them', 'Sam');
    expect(t.media.map((m) => m.path)).toEqual(['r1/them/a.jpg', 'r1/them/c.mp4']);
    expect(t.media.every((m) => m.bucket === 'memories')).toBe(true);
    expect(t.text).toBe('Lagos\n\nA day out');
  });
  it('builds diary, letter and strip photo targets from just the item', () => {
    expect(diaryTarget({ id: 'd', title: null, body: 'words' }, 'r1', 'Sam')).toMatchObject({ kind: 'diary_entry', text: 'words', media: [] });
    expect(letterTarget({ id: 'l', subject: 'Hello', body: 'Dear you' }, 'r1', 'Sam')).toMatchObject({ kind: 'letter', text: 'Hello\n\nDear you' });
    expect(stripPhotoTarget({ id: 'p', storage_path: 'them/p.jpg' }, 'diary-media', 'r1', 'Sam')).toMatchObject({ kind: 'photo', text: null, media: [{ bucket: 'diary-media', path: 'them/p.jpg', kind: 'image' }] });
  });
});
