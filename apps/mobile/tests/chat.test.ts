import { describe, expect, it } from 'vitest';
import type { MessageRow } from '@klin/types';
import { buildRows, canEdit, cleanBody, dayLabel, preview, reactionChips, seenMessageId, sortMessages, unreadUpTo, type Msg } from '../features/chat/list';
import { chatReducer, initialChat } from '../features/chat/state';

const ME = 'me', THEM = 'them';
let n = 0;
const msg = (over: Partial<MessageRow> & { local?: 'sending' | 'failed' } = {}): Msg => ({
  id: `m${++n}`, conversation_id: 'c', relationship_id: 'r', sender_id: ME, client_id: `cl${n}`, kind: 'text', body: 'hi',
  reply_to_id: null, edited_at: null, deleted_at: null, created_at: '2026-11-20T10:00:00.000Z', ...over,
});
const at = (h: number, m = 0, day = 20) => new Date(Date.UTC(2026, 10, day, h, m)).toISOString();

describe('writing a message', () => {
  it('trims, keeps inner line breaks and refuses empty or over-long text', () => {
    expect(cleanBody('  hello\r\nthere  ')).toBe('hello\nthere');
    expect(cleanBody('   \n ')).toBeNull();
    expect(cleanBody('a'.repeat(4000))).toBe('a'.repeat(4000));
    expect(cleanBody('a'.repeat(4001))).toBeNull();
    expect(cleanBody('💗'.repeat(4000))).not.toBeNull();
  });
});

describe('order', () => {
  it('puts messages that are still sending after everything the server has, even with a clock that is ahead', () => {
    const a = msg({ created_at: at(10) });
    const b = msg({ created_at: at(11) });
    const pending = msg({ created_at: at(9), local: 'sending' });
    expect(sortMessages([pending, b, a]).map((m) => m.id)).toEqual([a.id, b.id, pending.id]);
  });
});

describe('rows for the list', () => {
  const now = new Date(2026, 10, 20, 18);
  it('groups one person\'s messages within five minutes and shows the time only on the last', () => {
    const a = msg({ created_at: new Date(2026, 10, 20, 10, 0).toISOString() });
    const b = msg({ created_at: new Date(2026, 10, 20, 10, 3).toISOString() });
    const c = msg({ created_at: new Date(2026, 10, 20, 10, 20).toISOString() });
    const rows = buildRows([a, b, c], ME, now).filter((r) => r.type === 'message');
    const byId = Object.fromEntries(rows.map((r) => [r.key, r]));
    expect(byId[a.id]).toMatchObject({ groupStart: true, groupEnd: false });
    expect(byId[b.id]).toMatchObject({ groupStart: false, groupEnd: true });
    expect(byId[c.id]).toMatchObject({ groupStart: true, groupEnd: true });
  });
  it('starts a new group when the sender changes', () => {
    const a = msg({ created_at: new Date(2026, 10, 20, 10, 0).toISOString() });
    const b = msg({ sender_id: THEM, created_at: new Date(2026, 10, 20, 10, 1).toISOString() });
    const rows = buildRows([a, b], ME, now).filter((r) => r.type === 'message');
    expect(rows.every((r) => r.type === 'message' && r.groupStart && r.groupEnd)).toBe(true);
  });
  it('comes out newest first, with a day separator above each day\'s first message', () => {
    const a = msg({ created_at: new Date(2026, 10, 19, 22, 0).toISOString() });
    const b = msg({ created_at: new Date(2026, 10, 20, 9, 0).toISOString() });
    const rows = buildRows([a, b], ME, now);
    expect(rows.map((r) => (r.type === 'day' ? `day:${r.label}` : r.key))).toEqual([b.id, 'day:Today', a.id, 'day:Yesterday']);
  });
  it('never groups across midnight', () => {
    const a = msg({ created_at: new Date(2026, 10, 19, 23, 59).toISOString() });
    const b = msg({ created_at: new Date(2026, 10, 20, 0, 1).toISOString() });
    const rows = buildRows([a, b], ME, now).filter((r) => r.type === 'message');
    expect(rows.every((r) => r.type === 'message' && r.groupStart && r.groupEnd)).toBe(true);
  });
  it('labels days in plain words', () => {
    const now2 = new Date(2026, 10, 20, 12);
    expect(dayLabel(new Date(2026, 10, 20, 1).toISOString(), now2)).toBe('Today');
    expect(dayLabel(new Date(2026, 10, 19, 23).toISOString(), now2)).toBe('Yesterday');
    expect(dayLabel(new Date(2026, 10, 16, 9).toISOString(), now2)).toBe('Monday');
    expect(dayLabel(new Date(2026, 9, 2, 9).toISOString(), now2)).toBe('2 October');
    expect(dayLabel(new Date(2025, 11, 31, 9).toISOString(), now2)).toBe('31 December 2025');
  });
});

describe('what you may do to a message', () => {
  const now = new Date('2026-11-20T10:10:00.000Z');
  it('lets you edit your own text for fifteen minutes', () => {
    expect(canEdit(msg({ created_at: '2026-11-20T10:00:00.000Z' }), ME, now)).toBe(true);
    expect(canEdit(msg({ created_at: '2026-11-20T09:54:00.000Z' }), ME, now)).toBe(false);
  });
  it('not someone else\'s, not a deleted one, not one still sending', () => {
    expect(canEdit(msg({ sender_id: THEM }), ME, now)).toBe(false);
    expect(canEdit(msg({ deleted_at: '2026-11-20T10:01:00.000Z', body: null }), ME, now)).toBe(false);
    expect(canEdit(msg({ local: 'sending' }), ME, now)).toBe(false);
    expect(canEdit(msg({ kind: 'appreciation' }), ME, now)).toBe(false);
  });
});

describe('read state', () => {
  const a = msg({ id: 'a', created_at: at(10) });
  const b = msg({ id: 'b', sender_id: THEM, created_at: at(11) });
  const c = msg({ id: 'c', created_at: at(12) });
  const d = msg({ id: 'd', created_at: at(13) });
  const sorted = [a, b, c, d];
  it('marks your latest message that your partner has read', () => {
    expect(seenMessageId(sorted, ME, 'b')).toBe('a');
    expect(seenMessageId(sorted, ME, 'c')).toBe('c');
    expect(seenMessageId(sorted, ME, 'd')).toBe('d');
  });
  it('shows nothing when they have read none, or the marker is not loaded', () => {
    expect(seenMessageId(sorted, ME, null)).toBeNull();
    expect(seenMessageId(sorted, ME, 'missing')).toBeNull();
  });
  it('finds what you have not read yet', () => {
    expect(unreadUpTo(sorted, ME, null)).toBe('b');
    expect(unreadUpTo(sorted, ME, 'b')).toBeNull();
    const e = msg({ id: 'e', sender_id: THEM, created_at: at(14) });
    expect(unreadUpTo([...sorted, e], ME, 'b')).toBe('e');
  });
  it('does not count your own messages as unread', () => expect(unreadUpTo([a, c, d], ME, null)).toBeNull());
});

describe('reactions and previews', () => {
  it('counts each emoji and knows which are yours', () => {
    const rs = [
      { message_id: 'x', user_id: ME, emoji: '❤️' }, { message_id: 'x', user_id: THEM, emoji: '❤️' },
      { message_id: 'x', user_id: THEM, emoji: '😂' }, { message_id: 'y', user_id: ME, emoji: '👍' },
    ];
    expect(reactionChips(rs, 'x', ME)).toEqual([{ emoji: '❤️', count: 2, mine: true }, { emoji: '😂', count: 1, mine: false }]);
    expect(reactionChips(rs, 'z', ME)).toEqual([]);
  });
  it('previews briefly and honestly', () => {
    expect(preview(undefined)).toBe('Message not available');
    expect(preview(msg({ deleted_at: at(1), body: null }))).toBe('Message deleted');
    expect(preview(msg({ body: 'a\n\n b' }))).toBe('a b');
    expect(Array.from(preview(msg({ body: 'x'.repeat(200) }))).length).toBe(91);
  });
});

describe('the conversation state', () => {
  const sent = (id: string, over: Partial<MessageRow> = {}) => ({ ...msg({ id, ...over }) }) as MessageRow;
  it('shows a message at once and confirms it when the server row arrives, without a duplicate', () => {
    let s = chatReducer(initialChat, { type: 'local_add', message: msg({ id: 'k', local: 'sending' }) });
    expect(s.messages['k']?.local).toBe('sending');
    s = chatReducer(s, { type: 'upsert', message: sent('k') });
    expect(Object.keys(s.messages)).toEqual(['k']);
    expect(s.messages['k']?.local).toBeUndefined();
  });
  it('a late "failed" never overwrites a message the server already confirmed', () => {
    let s = chatReducer(initialChat, { type: 'local_add', message: msg({ id: 'k', local: 'sending' }) });
    s = chatReducer(s, { type: 'upsert', message: sent('k') });
    s = chatReducer(s, { type: 'local_status', id: 'k', status: 'failed' });
    expect(s.messages['k']?.local).toBeUndefined();
  });
  it('marks a failure and lets it be retried or dropped, but never drops a stored message', () => {
    let s = chatReducer(initialChat, { type: 'local_add', message: msg({ id: 'k', local: 'sending' }) });
    s = chatReducer(s, { type: 'local_status', id: 'k', status: 'failed' });
    expect(s.messages['k']?.local).toBe('failed');
    s = chatReducer(s, { type: 'local_status', id: 'k', status: 'sending' });
    expect(s.messages['k']?.local).toBe('sending');
    s = chatReducer(s, { type: 'local_drop', id: 'k' });
    expect(s.messages['k']).toBeUndefined();
    s = chatReducer(s, { type: 'upsert', message: sent('stored') });
    s = chatReducer(s, { type: 'local_drop', id: 'stored' });
    expect(s.messages['stored']).toBeDefined();
  });
  it('a catch-up load keeps what is still sending and what was loaded before', () => {
    let s = chatReducer(initialChat, { type: 'loaded', messages: [sent('old')], reactions: [], hasMore: true });
    s = chatReducer(s, { type: 'local_add', message: msg({ id: 'k', local: 'sending' }) });
    s = chatReducer(s, { type: 'loaded', messages: [sent('new')], reactions: [] });
    expect(Object.keys(s.messages).sort()).toEqual(['k', 'new', 'old']);
    expect(s.hasMore).toBe(true);
  });
  it('shows a deletion that arrives live as a tombstone', () => {
    let s = chatReducer(initialChat, { type: 'upsert', message: sent('x', { body: 'secret' }) });
    s = chatReducer(s, { type: 'upsert', message: sent('x', { body: null, deleted_at: at(5) }) });
    expect(s.messages['x']?.body).toBeNull();
    expect(s.messages['x']?.deleted_at).not.toBeNull();
  });
  it('adds and removes a reaction once, however many times it is told', () => {
    const r = { message_id: 'x', user_id: ME, emoji: '❤️' };
    let s = chatReducer(initialChat, { type: 'reaction_add', reaction: r });
    s = chatReducer(s, { type: 'reaction_add', reaction: r });
    expect(s.reactions).toHaveLength(1);
    s = chatReducer(s, { type: 'reaction_remove', messageId: 'x', userId: ME, emoji: '❤️' });
    expect(s.reactions).toHaveLength(0);
  });
  it('tracks the two read markers separately', () => {
    let s = chatReducer(initialChat, { type: 'read', partnerReadId: 'a' });
    s = chatReducer(s, { type: 'read', myReadId: 'b' });
    expect([s.partnerReadId, s.myReadId]).toEqual(['a', 'b']);
  });
  it('forgets everything on reset', () => expect(chatReducer(chatReducer(initialChat, { type: 'upsert', message: sent('x') }), { type: 'reset' })).toEqual(initialChat));
});

import { uuidv4 } from '../lib/uuid';
describe('message ids', () => {
  it('makes a valid version 4 uuid', () => {
    const fixed = (b: Uint8Array) => { b.fill(0xff); return b; };
    expect(uuidv4(fixed)).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff');
    expect(uuidv4()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
  it('does not repeat', () => expect(new Set(Array.from({ length: 200 }, () => uuidv4())).size).toBe(200));
});

describe('photos and videos in the chat', () => {
  const file = { id: 'f1', storage_path: 'r/u/m.jpg', mime_type: 'image/jpeg', width: 800, height: 600, duration_ms: null, thumb_path: 'r/u/m-t.jpg' };
  const photo = { id: 'p1', conversation_id: 'c', relationship_id: 'r', sender_id: 'a', client_id: 'p1', kind: 'image' as const, body: null, reply_to_id: null, edited_at: null, deleted_at: null, created_at: '2026-12-06T10:00:00Z' };
  it('previews a photo or a video as what it is', () => {
    expect(preview(photo)).toBe('Photo');
    expect(preview({ ...photo, kind: 'video' })).toBe('Video');
    expect(preview({ ...photo, deleted_at: '2026-12-06T11:00:00Z' })).toBe('Message deleted');
  });
  it('keeps the files when a live update arrives without them', () => {
    let s = chatReducer(initialChat, { type: 'loaded', messages: [{ ...photo, message_attachments: [file] }], reactions: [] });
    s = chatReducer(s, { type: 'upsert', message: { ...photo } });
    expect(s.messages.p1?.message_attachments).toEqual([file]);
  });
  it('takes the files when the update carries them', () => {
    let s = chatReducer(initialChat, { type: 'upsert', message: { ...photo } });
    expect(s.messages.p1?.message_attachments).toBeUndefined();
    s = chatReducer(s, { type: 'upsert', message: { ...photo, message_attachments: [file] } });
    expect(s.messages.p1?.message_attachments).toEqual([file]);
  });
  it('drops the files when the message is deleted', () => {
    let s = chatReducer(initialChat, { type: 'loaded', messages: [{ ...photo, message_attachments: [file] }], reactions: [] });
    s = chatReducer(s, { type: 'upsert', message: { ...photo, deleted_at: '2026-12-06T11:00:00Z' } });
    expect(s.messages.p1?.message_attachments).toEqual([]);
  });
  it('cannot be edited, because there are no words to edit', () => expect(canEdit(photo as never, 'a', new Date('2026-12-06T10:01:00Z'))).toBe(false));
});
