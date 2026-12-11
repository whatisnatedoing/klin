import { describe, expect, it } from 'vitest';
import { cleanQuery, excerpt, lineText, nextCursor, parts, SEARCH_PAGE, whoWhen, type Hit } from '../features/chat/search';
import { hasUnread, unreadLabel } from '../features/chat/unread';
import { charsLeft, cleanThanks, STARTERS } from '../features/appreciation/state';
import { canEdit } from '../features/chat/list';

const hit = (i: number): Hit => ({ id: `m${i}`, sender_id: 'a', kind: 'text', body: 'x', created_at: `2026-11-0${(i % 9) + 1}T10:00:00.000Z` });

describe('search query', () => {
  it('needs two to a hundred characters once trimmed', () => {
    expect(cleanQuery(' a ')).toBeNull();
    expect(cleanQuery(' ab ')).toBe('ab');
    expect(cleanQuery('x'.repeat(100))).toHaveLength(100);
    expect(cleanQuery('x'.repeat(101))).toBeNull();
    expect(cleanQuery('   ')).toBeNull();
  });
  it('counts a character, not a code unit', () => {
    expect(cleanQuery('😀')).toBeNull();
    expect(cleanQuery('😀😀')).toBe('😀😀');
  });
});

describe('result display', () => {
  it('centres an excerpt on the match and marks the cut', () => {
    const body = `${'before '.repeat(20)}Bukka Hut${' after'.repeat(20)}`;
    const e = excerpt(body, 'bukka');
    expect(e.startsWith('…')).toBe(true);
    expect(e.endsWith('…')).toBe(true);
    expect(e.toLowerCase()).toContain('bukka');
  });
  it('splits a line into plain and matching pieces, ignoring capitals', () => {
    expect(parts('Dinner at Bukka Hut', 'bukka')).toEqual([{ text: 'Dinner at ', hit: false }, { text: 'Bukka', hit: true }, { text: ' Hut', hit: false }]);
    expect(parts('Bukka', 'bukka')).toEqual([{ text: 'Bukka', hit: true }]);
    expect(parts('nothing here', 'zz')).toEqual([{ text: 'nothing here', hit: false }]);
  });
  it('says who and when', () => {
    const now = new Date('2026-11-12T12:00:00');
    expect(whoWhen({ sender_id: 'me', created_at: '2026-11-12T09:05:00' }, 'me', 'Ada', now)).toBe('You, Today 09:05');
    expect(whoWhen({ sender_id: 'her', created_at: '2026-11-11T18:42:00' }, 'me', 'Ada', now)).toBe('Ada, Yesterday 18:42');
  });
  it('shows a word for a photo or a video in the lines around a result', () => {
    expect(lineText({ kind: 'image', body: null })).toBe('Photo');
    expect(lineText({ kind: 'video', body: null })).toBe('Video');
    expect(lineText({ kind: 'text', body: '  a \n b ' })).toBe('a b');
  });
});

describe('paging', () => {
  it('asks for more after a full page, from the last result', () => {
    const full = Array.from({ length: SEARCH_PAGE }, (_, i) => hit(i));
    expect(nextCursor(full)).toBe(full[SEARCH_PAGE - 1]!.created_at);
  });
  it('stops after a short page or an empty one', () => {
    expect(nextCursor([hit(1), hit(2)])).toBeNull();
    expect(nextCursor([])).toBeNull();
  });
});

describe('unread dot', () => {
  it('shows only for a positive count', () => {
    expect(hasUnread(3)).toBe(true);
    expect(hasUnread(0)).toBe(false);
    expect(hasUnread(null)).toBe(false);
    expect(hasUnread(undefined)).toBe(false);
    expect(hasUnread(NaN)).toBe(false);
    expect(hasUnread(-1)).toBe(false);
  });
  it('says the count aloud, and stops counting at 99', () => {
    expect(unreadLabel(0)).toBe('Chat');
    expect(unreadLabel(1)).toBe('Chat, 1 unread');
    expect(unreadLabel(42)).toBe('Chat, 42 unread');
    expect(unreadLabel(100)).toBe('Chat, more than 99 unread');
  });
});

describe('thank-you', () => {
  it('needs words, trims the ends and keeps line breaks inside', () => {
    expect(cleanThanks('   ')).toBeNull();
    expect(cleanThanks('  Thank you\r\nfor today  ')).toBe('Thank you\nfor today');
  });
  it('stops at 280 characters', () => {
    expect(cleanThanks('x'.repeat(280))).toHaveLength(280);
    expect(cleanThanks('x'.repeat(281))).toBeNull();
    expect(charsLeft('x'.repeat(270))).toBe(10);
    expect(charsLeft('  ')).toBe(280);
  });
  it('offers starters that are themselves valid', () => {
    expect(STARTERS.length).toBeGreaterThan(0);
    for (const s of STARTERS) expect(cleanThanks(s)).toBe(s);
  });
  it('cannot be edited after it is sent', () => {
    const m = { id: 'x', conversation_id: 'c', relationship_id: 'r', sender_id: 'me', client_id: 'x', kind: 'appreciation', body: 'Thanks', reply_to_id: null, edited_at: null, deleted_at: null, created_at: new Date().toISOString() } as never;
    expect(canEdit(m, 'me')).toBe(false);
  });
});
