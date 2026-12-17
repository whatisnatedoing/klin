import { describe, expect, it } from 'vitest';
import { canSend, chatRows, composerNote, groupByKind, profileLine, sendLine, todayLabel, todayPill, type LocalReply } from '../features/assistant/view';
import type { AiMessageRow, AttachableItem } from '../features/assistant/types';

const msg = (id: string, role: 'user' | 'assistant', at: string, body = id): AiMessageRow => ({ id, conversation_id: 'c1', role, body, attached_context: null, created_at: at });
const t = (used: number, limit = 10, enabled = true) => ({ used, daily_limit: limit, enabled });
const item = (kind: AttachableItem['kind'], id: string): AttachableItem => ({ kind, id, label: `L${id}`, detail: '2026-01-01' });

describe('todayPill / todayLabel', () => {
  it('shows what is left, and nothing when off or unknown', () => {
    expect(todayPill(t(4))).toBe('6 of 10 today');
    expect(todayPill(t(12))).toBe('0 of 10 today');
    expect(todayPill(t(0, 10, false))).toBe('');
    expect(todayPill(null)).toBe('');
    expect(todayLabel(t(9))).toBe('1 message left today, out of 10');
    expect(todayLabel(t(4))).toBe('6 messages left today, out of 10');
  });
});

describe('chatRows', () => {
  const stored = [msg('a', 'user', '2026-01-01T10:00:00Z'), msg('b', 'assistant', '2026-01-01T10:00:05Z')];
  it('adds the waiting message only for the same chat', () => {
    const pending = { conversationId: 'c1', body: 'hi', attachments: [item('memory', '1')], at: Date.parse('2026-01-01T11:00:00Z') };
    const rows = chatRows(stored, [], pending, 'c1');
    expect(rows.map((r) => r.id)).toEqual(['a', 'b', `pending-${pending.at}`]);
    expect(rows[2]?.attached_context).toHaveLength(1);
    expect(chatRows(stored, [], pending, 'other')).toHaveLength(2);
  });
  it('keeps unsaved replies, with what was asked, in order', () => {
    const local: LocalReply[] = [{ id: 'l1', conversationId: 'c1', body: 'safety', at: Date.parse('2026-01-01T12:00:00Z'), asked: 'q' }];
    const rows = chatRows(stored, local, null, 'c1');
    expect(rows.map((r) => [r.role, r.body])).toEqual([['user', 'a'], ['assistant', 'b'], ['user', 'q'], ['assistant', 'safety']]);
    expect(chatRows(stored, local, null, 'zzz')).toHaveLength(2);
  });
});

describe('canSend / composerNote', () => {
  it('needs text, a ready assistant and no send in flight', () => {
    expect(canSend('hello', { sending: false, status: 'ready' })).toBe(true);
    expect(canSend('   ', { sending: false, status: 'ready' })).toBe(false);
    expect(canSend('hello', { sending: true, status: 'ready' })).toBe(false);
    expect(canSend('hello', { sending: false, status: 'used_up' })).toBe(false);
    expect(canSend('hello', { sending: false, status: 'off' })).toBe(false);
    expect(canSend('x'.repeat(4001), { sending: false, status: 'ready' })).toBe(false);
  });
  it('says something only when it matters', () => {
    expect(composerNote('ready', t(2))).toBe('');
    expect(composerNote('ready', t(7))).toBe('3 messages left today.');
    expect(composerNote('ready', t(9))).toBe('1 message left today.');
    expect(composerNote('used_up', t(10))).toMatch(/tomorrow/);
  });
});

describe('attach wording', () => {
  it('names exactly what is sent', () => {
    expect(sendLine([])).toMatch(/Pick an item/);
    expect(sendLine([{ label: 'A' }, { label: 'B' }])).toBe('This will be sent: “A”, “B”.');
  });
  it('groups only the kinds that have items, in a fixed order', () => {
    const g = groupByKind([item('letter', '3'), item('diary_entry', '1'), item('letter', '4')]);
    expect(g.map((x) => [x.kind, x.title, x.items.length])).toEqual([['diary_entry', 'Diary entries', 1], ['letter', 'Letters', 2]]);
  });
});

describe('profileLine', () => {
  it('describes the state in plain words', () => {
    expect(profileLine(t(3), true)).toBe('On. 7 of 10 messages left today');
    expect(profileLine(t(0, 10, false), true)).toMatch(/^Off/);
    expect(profileLine(null, false)).toBe('Help finding the words');
  });
});
