import { describe, expect, it } from 'vitest';
import { BODY_MAX, SUBJECT_MAX, arrival, choicesFor, inView, isUnread, kindOf, letterProblem, newestUnread, nextAnniversary, occasionLabel, parseWhen, sealPromise, titleOf, unreadCount, whenLabel, type Letter, type Mark } from '../features/letters/state';
import { targetFor } from '../features/notifications/route';

const now = new Date(2026, 11, 2, 12, 0, 0);   // Wednesday 2 December 2026, 12:00 local
const at = (d: Date) => d.toISOString();
const L = (id: string, o: Partial<Letter> = {}): Letter => ({ id, author_id: 'me', recipient_id: 'them', subject: null, body: 'Dear you.', occasion: null, deliver_at: null, created_at: `2026-11-0${id}T10:00:00Z`, ...o });
const past = at(new Date(2026, 11, 1, 9)), later = at(new Date(2026, 11, 5, 9)), soon = at(new Date(2026, 11, 3, 9));

describe('writing a letter', () => {
  it('needs words, and the limits match the database', () => {
    expect([SUBJECT_MAX, BODY_MAX]).toEqual([120, 20000]);
    expect(letterProblem('', ' ')).not.toBeNull();
    expect(letterProblem('', 'Hello.')).toBeNull();
    expect(letterProblem('', 'x'.repeat(20001))).toMatch(/1 characters too long/);
    expect(letterProblem('s'.repeat(121), 'ok')).toMatch(/subject is 1 characters too long/);
  });
  it('names the occasions', () => { expect(occasionLabel('thank_you')).toBe('Thank you'); expect(occasionLabel(null)).toBeNull(); });
});

describe('what a letter is right now', () => {
  it('is a draft with no date, sealed before it, delivered from it on', () => {
    expect(kindOf(L('1'), now)).toBe('draft');
    expect(kindOf(L('1', { deliver_at: later }), now)).toBe('scheduled');
    expect(kindOf(L('1', { deliver_at: past }), now)).toBe('delivered');
    expect(kindOf(L('1', { deliver_at: at(now) }), now)).toBe('delivered');
  });
  it('says when it arrives or arrived', () => {
    expect(arrival(L('1'), now)).toBe('Draft');
    expect(arrival(L('1', { deliver_at: later }), now)).toBe('Arrives Saturday 5 December, 09:00');
    expect(arrival(L('1', { deliver_at: past }), now)).toBe('Arrived Tuesday 1 December, 09:00');
  });
  it('titles a letter by its subject or the start of its words', () => {
    expect(titleOf({ subject: 'For Ada', body: 'x' })).toBe('For Ada');
    expect(titleOf({ subject: null, body: 'Dear Ada, I have been meaning to tell you something for weeks now.' }).endsWith('…')).toBe(true);
  });
});

describe('the lists', () => {
  const rows = [
    L('1'),                                                                // my draft
    L('2', { deliver_at: later }),                                         // mine, arrives Saturday
    L('3', { deliver_at: soon }),                                          // mine, arrives tomorrow
    L('4', { deliver_at: past }),                                          // mine, arrived
    L('5', { author_id: 'them', recipient_id: 'me', deliver_at: past }),   // to me, arrived
    L('6', { author_id: 'them', recipient_id: 'me', deliver_at: at(new Date(2026, 10, 20)) }),
  ];
  const none: Mark[] = [];
  it('Received is what has arrived for you, newest first', () => { expect(inView(rows, none, 'received', 'me', now, false).map((l) => l.id)).toEqual(['5', '6']); });
  it('Sent puts the next to arrive first, then what has arrived, newest first', () => { expect(inView(rows, none, 'sent', 'me', now, false).map((l) => l.id)).toEqual(['3', '2', '4']); });
  it('Drafts are yours and undated', () => { expect(inView(rows, none, 'drafts', 'me', now, false).map((l) => l.id)).toEqual(['1']); });
  it('a letter that has not arrived is never in someone else’s received list', () => {
    expect(inView([L('7', { author_id: 'them', recipient_id: 'me', deliver_at: later })], none, 'received', 'me', now, false)).toEqual([]);
  });
  it('archiving moves a letter between the main list and the archive, per person', () => {
    const marks: Mark[] = [{ letter_id: '5', read_at: null, archived: true }];
    expect(inView(rows, marks, 'received', 'me', now, false).map((l) => l.id)).toEqual(['6']);
    expect(inView(rows, marks, 'received', 'me', now, true).map((l) => l.id)).toEqual(['5']);
  });
});

describe('letters waiting for you', () => {
  const rows = [L('5', { author_id: 'them', recipient_id: 'me', deliver_at: past }), L('6', { author_id: 'them', recipient_id: 'me', deliver_at: at(new Date(2026, 10, 20)) }), L('2', { deliver_at: past })];
  it('counts the ones you have not opened, and not your own', () => {
    expect(unreadCount(rows, [], 'me', now)).toBe(2);
    expect(unreadCount(rows, [{ letter_id: '5', read_at: '2026-12-01T10:00:00Z', archived: false }], 'me', now)).toBe(1);
  });
  it('finds the newest', () => { expect(newestUnread(rows, [], 'me', now)?.id).toBe('5'); });
  it('does not count a letter that has not arrived', () => { expect(isUnread(L('9', { author_id: 'them', recipient_id: 'me', deliver_at: later }), [], 'me', now)).toBe(false); });
});

describe('choosing when', () => {
  it('offers now, this evening, tomorrow morning, and the anniversary', () => {
    const c = choicesFor(now, '2022-02-14');
    expect(c.map((x) => x.key)).toEqual(['now', 'evening', 'morning', 'anniversary']);
    expect(c[0]?.at).toBeNull();
    expect(c[1]?.at?.getHours()).toBe(20);
    expect(c[2]?.at?.getDate()).toBe(3);
    expect(c[3]?.label).toContain('14 February');
  });
  it('leaves out this evening when it is nearly evening, and the anniversary when none is set', () => {
    const c = choicesFor(new Date(2026, 11, 2, 19, 30), null);
    expect(c.map((x) => x.key)).toEqual(['now', 'morning']);
  });
  it('finds the next anniversary at 09:00, today’s included while the morning is ahead', () => {
    expect(nextAnniversary('2022-02-14', now)).toEqual(new Date(2027, 1, 14, 9));
    expect(nextAnniversary('2022-12-02', new Date(2026, 11, 2, 8))).toEqual(new Date(2026, 11, 2, 9));
    expect(nextAnniversary('2022-12-02', new Date(2026, 11, 2, 10))).toEqual(new Date(2027, 11, 2, 9));
    expect(nextAnniversary('2024-02-29', now)).toEqual(new Date(2027, 1, 28, 9));
    expect(nextAnniversary(null, now)).toBeNull();
  });
  it('reads a typed date and time', () => {
    const r = parseWhen('14', '2', '2027', '9', '30', now);
    expect(r.ok && r.at).toEqual(new Date(2027, 1, 14, 9, 30));
  });
  it('refuses what is not a real moment ahead', () => {
    expect(parseWhen('31', '2', '2027', '9', '0', now).ok).toBe(false);
    expect(parseWhen('14', '2', '2027', '25', '0', now).ok).toBe(false);
    expect(parseWhen('1', '12', '2026', '9', '0', now).ok).toBe(false);
    expect(parseWhen('2', '12', '2026', '12', '0', now).ok).toBe(false);
    const far = parseWhen('2', '12', '2037', '9', '0', now);
    expect(!far.ok && far.message).toMatch(/10 years/);
  });
  it('says plainly what will happen', () => {
    expect(sealPromise('Ada', null)).toBe('Ada will get it straight away.');
    expect(sealPromise('Ada', new Date(2026, 11, 5, 9))).toBe('Ada will not know it is coming. It arrives Saturday 5 December, 09:00.');
    expect(whenLabel(new Date(2026, 11, 5, 9, 5))).toBe('Saturday 5 December, 09:05');
  });
});

describe('a notification about it', () => {
  const id = '3f2b8c1e-9d4a-4b6e-8f1a-2c7d5e9a0b11';
  it('opens that letter', () => { expect(targetFor({ t: 'letter', id })).toEqual({ pathname: '/letters/[id]', params: { id } }); });
  it('opens nothing without a real id', () => { expect(targetFor({ t: 'letter' })).toBeNull(); expect(targetFor({ t: 'letter', id: 'x/../y' })).toBeNull(); });
});
