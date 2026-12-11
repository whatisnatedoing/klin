import { describe, expect, it } from 'vitest';
import { checkReceipts, queueReminders, runPush, sendDue, type Deps, type Row, type Stored, type Ticket } from '../../../supabase/functions/_shared/push.ts';
import type { ReminderEvent } from '../../../supabase/functions/_shared/reminders.ts';

const row = (id: string, user_id: string, over: Partial<Row> = {}): Row => ({ id, user_id, kind: 'message', title: 'A1', body: 'Sent you a message', data: { t: 'message' }, ...over });
const event = (over: Partial<ReminderEvent> = {}): ReminderEvent => ({
  id: 'e1', relationship_id: 'r', author_id: 'a', visibility: 'shared', title: 'Dinner', all_day: false, starts_on: '2026-12-05', ends_on: '2026-12-05', start_time: '19:30:00',
  timezone: 'Africa/Lagos', recurrence: null, remind_before_minutes: 60, created_at: '2026-11-01T00:00:00Z', updated_at: '2026-11-01T00:00:00Z', recipients: ['a', 'b'], ...over,
});

/** An in-memory database and Expo, recording what was done. */
function fake(o: {
  now?: string; rows?: Row[]; devices?: Record<string, string[]>; events?: ReminderEvent[]; previews?: Record<string, boolean>;
  ticket?: (to: string) => Ticket; sendThrows?: boolean; awaiting?: { id: string; tickets: Stored[] }[]; receipts?: Record<string, { status: 'ok' } | { status: 'error'; details?: { error?: string } }>;
} = {}) {
  const log = { sent: [] as Row[], marked: [] as { id: string; tickets: Stored[]; error: string | null }[], failed: [] as string[], disabled: [] as string[], queued: [] as { user_id: string; title: string; body: string; dedupe: string }[], checked: [] as string[], messages: [] as { to: string; title: string; body?: string }[] };
  const seen = new Set<string>();
  const d: Deps = {
    now: () => new Date(o.now ?? '2026-12-05T17:31:00Z'),
    candidates: async () => o.events ?? [],
    preview: async (u) => o.previews?.[u] ?? false,
    queue: async (p) => { const k = `${p.user_id}:${p.dedupe}`; if (seen.has(k)) return false; seen.add(k); log.queued.push(p); return true; },
    claim: async () => o.rows ?? [],
    devices: async (ids) => ids.flatMap((id) => (o.devices?.[id] ?? []).map((t) => ({ user_id: id, expo_push_token: t }))),
    send: async (messages) => {
      if (o.sendThrows) throw new Error('expo_503');
      log.messages.push(...messages.map((m) => ({ to: m.to, title: m.title, body: m.body })));
      return messages.map((m, i) => o.ticket?.(m.to) ?? { status: 'ok' as const, id: `t-${m.to}-${i}` });
    },
    markSent: async (id, tickets, error) => { log.marked.push({ id, tickets, error }); },
    markFailed: async (id) => { log.failed.push(id); },
    disable: async (tokens) => { log.disabled.push(...tokens); },
    awaitingReceipts: async () => o.awaiting ?? [],
    receipts: async () => o.receipts ?? {},
    markChecked: async (ids) => { log.checked.push(...ids); },
  };
  return { d, log };
}

describe('queueing reminders', () => {
  it('queues one per person, once, however often it runs', async () => {
    const f = fake({ events: [event()] });
    expect(await queueReminders(f.d)).toBe(2);
    expect(await queueReminders(f.d)).toBe(0);
    expect(f.log.queued.map((q) => q.user_id)).toEqual(['a', 'b']);
  });
  it('speaks for each person according to their own preview choice', async () => {
    const f = fake({ events: [event()], previews: { a: true } });
    await queueReminders(f.d);
    const by = Object.fromEntries(f.log.queued.map((q) => [q.user_id, q.title]));
    expect(by).toEqual({ a: 'Dinner', b: 'Coming up' });
  });
  it('a private event goes to its author only', async () => {
    const f = fake({ events: [event({ visibility: 'private', recipients: ['a'] })] });
    await queueReminders(f.d);
    expect(f.log.queued.map((q) => q.user_id)).toEqual(['a']);
  });
  it('nothing is queued when nothing is due', async () => {
    expect(await queueReminders(fake({ events: [event()], now: '2026-12-05T12:00:00Z' }).d)).toBe(0);
  });
});

describe('sending', () => {
  it('sends to every device a person has, and records the tickets', async () => {
    const f = fake({ rows: [row('1', 'b')], devices: { b: ['ExponentPushToken[b1]', 'ExponentPushToken[b2]'] } });
    const r = await sendDue(f.d);
    expect(f.log.messages.map((m) => m.to)).toEqual(['ExponentPushToken[b1]', 'ExponentPushToken[b2]']);
    expect(r).toMatchObject({ sent: 1, delivered_to: 2, failed: 0 });
    expect(f.log.marked[0]!.tickets.map((t) => t.token)).toEqual(['ExponentPushToken[b1]', 'ExponentPushToken[b2]']);
    expect(f.log.marked[0]!.error).toBeNull();
  });
  it('closes a row for someone with no device left, so it is not retried', async () => {
    const f = fake({ rows: [row('1', 'b')], devices: {} });
    expect(await sendDue(f.d)).toMatchObject({ sent: 1, delivered_to: 0 });
    expect(f.log.marked).toEqual([{ id: '1', tickets: [], error: 'no_device' }]);
    expect(f.log.messages).toEqual([]);
  });
  it('switches off a token that Expo says is dead', async () => {
    const f = fake({
      rows: [row('1', 'b')], devices: { b: ['ExponentPushToken[dead]', 'ExponentPushToken[live]'] },
      ticket: (to) => (to.includes('dead') ? { status: 'error', message: 'gone', details: { error: 'DeviceNotRegistered' } } : { status: 'ok', id: 'x' }),
    });
    const r = await sendDue(f.d);
    expect(f.log.disabled).toEqual(['ExponentPushToken[dead]']);
    expect(r.dead_tokens).toBe(1);
    expect(f.log.marked[0]!.error).toBeNull();                  // one device did get it
  });
  it('records the error when no device took it', async () => {
    const f = fake({ rows: [row('1', 'b')], devices: { b: ['ExponentPushToken[dead]'] }, ticket: () => ({ status: 'error', details: { error: 'DeviceNotRegistered' } }) });
    await sendDue(f.d);
    expect(f.log.marked[0]!.error).toBe('DeviceNotRegistered');
  });
  it('leaves the row for another try when Expo cannot be reached', async () => {
    const f = fake({ rows: [row('1', 'b')], devices: { b: ['ExponentPushToken[b1]'] }, sendThrows: true });
    expect(await sendDue(f.d)).toMatchObject({ sent: 0, failed: 1 });
    expect(f.log.failed).toEqual(['1']);
    expect(f.log.marked).toEqual([]);
  });
  it('sends in batches of at most one hundred', async () => {
    const rows = Array.from({ length: 250 }, (_, i) => row(`r${i}`, 'b'));
    let biggest = 0;
    const f = fake({ rows, devices: { b: ['ExponentPushToken[b1]'] } });
    const send = f.d.send;
    f.d.send = async (m) => { biggest = Math.max(biggest, m.length); return send(m); };
    expect((await sendDue(f.d)).sent).toBe(250);
    expect(biggest).toBe(100);
  });
  it('sends what the row says and nothing else about the person', async () => {
    const f = fake({ rows: [row('1', 'b', { title: 'A1', body: null })], devices: { b: ['ExponentPushToken[b1]'] } });
    await sendDue(f.d);
    expect(f.log.messages[0]).toEqual({ to: 'ExponentPushToken[b1]', title: 'A1', body: undefined });
  });
});

describe('receipts', () => {
  it('switches off tokens the phone services report as gone, and marks the rows checked', async () => {
    const f = fake({
      awaiting: [{ id: '1', tickets: [{ token: 'ExponentPushToken[b1]', id: 'tk1' }, { token: 'ExponentPushToken[b2]', id: 'tk2' }] }, { id: '2', tickets: [{ token: 'ExponentPushToken[b3]', error: 'x' }] }],
      receipts: { tk1: { status: 'ok' }, tk2: { status: 'error', details: { error: 'DeviceNotRegistered' } } },
    });
    expect(await checkReceipts(f.d)).toEqual({ receipts_checked: 2, dead_tokens: 1 });
    expect(f.log.disabled).toEqual(['ExponentPushToken[b2]']);
    expect(f.log.checked).toEqual(['1', '2']);
  });
  it('tries again next time if Expo cannot be asked', async () => {
    const f = fake({ awaiting: [{ id: '1', tickets: [{ token: 't', id: 'tk1' }] }] });
    f.d.receipts = async () => { throw new Error('down'); };
    expect(await checkReceipts(f.d)).toEqual({ receipts_checked: 0, dead_tokens: 0 });
    expect(f.log.checked).toEqual([]);
  });
});

describe('a full run', () => {
  it('queues, sends and reports counts only', async () => {
    const f = fake({ events: [event()], rows: [row('1', 'a')], devices: { a: ['ExponentPushToken[a1]'] } });
    const counts = await runPush(f.d);
    expect(counts).toEqual({ queued: 2, sent: 1, delivered_to: 1, failed: 0, dead_tokens: 0, receipts_checked: 0 });
  });
});
