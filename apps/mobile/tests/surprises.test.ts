import { describe, expect, it } from 'vitest';
import { BODY_MAX, bodyProblem, choicesFor, forMe, hasArrived, isReminder, lineFor, parseWhen, promise, sent, waiting, type Surprise } from '../features/surprises/state';

const ME = 'me', THEM = 'them';
const NOW = new Date(2026, 11, 6, 14, 0, 0);   // Sunday 6 December 2026, 14:00 in the phone's own time
const s = (id: string, author: string, recipient: string, deliver: Date): Surprise => ({ id, author_id: author, recipient_id: recipient, body: id, deliver_at: deliver.toISOString(), created_at: NOW.toISOString() });
const ago = (h: number) => new Date(NOW.getTime() - h * 3_600_000);
const ahead = (h: number) => new Date(NOW.getTime() + h * 3_600_000);

describe('what a surprise is', () => {
  it('is a reminder when it is for yourself and a note when it is for your partner', () => {
    expect(isReminder(s('a', ME, ME, ahead(1)))).toBe(true);
    expect(isReminder(s('a', ME, THEM, ahead(1)))).toBe(false);
  });
  it('has arrived exactly when its time has come', () => {
    expect(hasArrived(s('a', ME, THEM, ago(1)), NOW)).toBe(true);
    expect(hasArrived(s('a', ME, THEM, NOW), NOW)).toBe(true);
    expect(hasArrived(s('a', ME, THEM, ahead(1)), NOW)).toBe(false);
  });
  it('wants words, but not too many', () => {
    expect(bodyProblem('   ')).toMatch(/Write something/);
    expect(bodyProblem('x'.repeat(BODY_MAX))).toBeNull();
    expect(bodyProblem('x'.repeat(BODY_MAX + 1))).toMatch(/280/);
    expect(bodyProblem('💗'.repeat(BODY_MAX))).toBeNull();
  });
});

describe('the lists', () => {
  const rows = [
    s('from-them-arrived', THEM, ME, ago(2)), s('from-them-older', THEM, ME, ago(30)), s('my-reminder-due', ME, ME, ago(1)),
    s('my-reminder-waiting', ME, ME, ahead(5)), s('my-note-waiting', ME, THEM, ahead(2)), s('my-note-arrived', ME, THEM, ago(3)),
  ];
  it('shows what has arrived for you, newest first, your own due reminders included', () =>
    expect(forMe(rows, ME, NOW).map((x) => x.id)).toEqual(['my-reminder-due', 'from-them-arrived', 'from-them-older']));
  it('shows what you are still waiting to send, soonest first', () =>
    expect(waiting(rows, ME, NOW).map((x) => x.id)).toEqual(['my-note-waiting', 'my-reminder-waiting']));
  it('shows the notes you have sent that arrived, not your reminders', () =>
    expect(sent(rows, ME, NOW).map((x) => x.id)).toEqual(['my-note-arrived']));
  it('never lists your partner’s notes as waiting or sent for you', () => {
    expect(waiting(rows, THEM, NOW).map((x) => x.id)).toEqual([]);
    expect(forMe(rows, THEM, NOW).map((x) => x.id)).toEqual(['my-note-arrived']);
  });
  it('says who it is from or for', () => {
    expect(lineFor(s('a', THEM, ME, new Date(2026, 11, 5, 8, 0)), ME, 'Ada')).toMatch(/^From Ada, /);
    expect(lineFor(s('a', ME, THEM, new Date(2026, 11, 8, 8, 0)), ME, 'Ada')).toMatch(/^For Ada, /);
    expect(lineFor(s('a', ME, ME, new Date(2026, 11, 8, 8, 0)), ME, 'Ada')).toMatch(/^Reminder, /);
  });
});

describe('choosing when', () => {
  it('offers this evening, tomorrow morning and a week from now', () => {
    const c = choicesFor(NOW);
    expect(c.map((x) => x.key)).toEqual(['evening', 'morning', 'week']);
    expect(c[0]!.at).toEqual(new Date(2026, 11, 6, 20, 0));
    expect(c[1]!.at).toEqual(new Date(2026, 11, 7, 8, 0));
    expect(c[2]!.at).toEqual(new Date(2026, 11, 13, 9, 0));
  });
  it('drops this evening when it is less than an hour away', () => expect(choicesFor(new Date(2026, 11, 6, 19, 30)).map((x) => x.key)).toEqual(['morning', 'week']));
  it('rolls over the end of the month', () => expect(choicesFor(new Date(2026, 11, 30, 21, 0))[0]!.at).toEqual(new Date(2026, 11, 31, 8, 0)));
  it('accepts a typed day and time ahead of now', () => {
    const r = parseWhen('14', '2', '2027', '9', '30', NOW);
    expect(r.ok && r.at).toEqual(new Date(2027, 1, 14, 9, 30));
  });
  it('refuses a time that has passed, without telling you to send it now', () => {
    const r = parseWhen('1', '12', '2026', '9', '00', NOW);
    expect(r).toEqual({ ok: false, message: 'Pick a time that has not passed yet.' });
  });
  it('refuses more than a year ahead', () => expect(parseWhen('7', '12', '2027', '9', '00', NOW)).toEqual({ ok: false, message: 'A surprise can be set up to a year ahead.' }));
  it('refuses a date that is not real', () => expect(parseWhen('31', '2', '2027', '9', '00', NOW).ok).toBe(false));
  it('promises only what is true', () => {
    expect(promise(false, 'Ada', new Date(2026, 11, 7, 8, 0))).toMatch(/^Ada will not know it is coming\. It arrives /);
    expect(promise(true, 'Ada', new Date(2026, 11, 7, 8, 0))).toMatch(/^Klin will remind you on /);
  });
});
