// Sending notifications: queue reminders that are due, send what is waiting, then check that Expo got them to the phones.
// The database and Expo are passed in (`Deps`), so the tests run this with fakes.
import { byFire, dueReminders, reminderWords, type ReminderEvent } from './reminders.ts';

export type Row = { id: string; user_id: string; kind: string; title: string; body: string | null; data: Record<string, unknown> };
export type Message = { to: string; title: string; body?: string; data: Record<string, unknown>; sound: 'default'; priority: 'high'; channelId: 'default' | 'calls'; ttl?: number };
export type Ticket = { status: 'ok'; id: string } | { status: 'error'; message?: string; details?: { error?: string } };
export type Receipt = { status: 'ok' } | { status: 'error'; message?: string; details?: { error?: string } };
export type Stored = { token: string; id?: string; error?: string };

export type Deps = {
  now: () => Date;
  // reminders
  candidates: (from: string, to: string) => Promise<ReminderEvent[]>;
  preview: (userId: string) => Promise<boolean>;
  queue: (p: { user_id: string; kind: 'reminder'; title: string; body: string; data: Record<string, unknown>; dedupe: string }) => Promise<boolean>;
  // sending
  claim: (limit: number) => Promise<Row[]>;
  devices: (userIds: string[]) => Promise<{ user_id: string; expo_push_token: string }[]>;
  send: (messages: Message[]) => Promise<Ticket[]>;        // one ticket per message, in order; throws when Expo cannot be reached
  markSent: (id: string, tickets: Stored[], error: string | null) => Promise<void>;
  markFailed: (id: string, error: string) => Promise<void>;
  disable: (tokens: string[]) => Promise<void>;
  // receipts
  awaitingReceipts: (olderThan: Date, newerThan: Date, limit: number) => Promise<{ id: string; tickets: Stored[] }[]>;
  receipts: (ids: string[]) => Promise<Record<string, Receipt>>;
  markChecked: (ids: string[]) => Promise<void>;
};

export const EXPO_BATCH = 100;
const RECEIPT_AFTER_MINUTES = 15;
const RECEIPT_GIVE_UP_HOURS = 24;

const chunk = <T>(xs: T[], n: number): T[][] => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));

export type Counts = { queued: number; sent: number; delivered_to: number; failed: number; dead_tokens: number; receipts_checked: number };

/** Queue the reminders that are due now. Safe to run every minute: the key stops a reminder being queued twice. */
export async function queueReminders(d: Deps): Promise<number> {
  const now = d.now();
  const day = now.toISOString().slice(0, 10);
  const events = await d.candidates(new Date(Date.parse(day) - 2 * 86400000).toISOString().slice(0, 10), new Date(Date.parse(day) + 10 * 86400000).toISOString().slice(0, 10));
  const due = dueReminders(events, now).sort(byFire);
  const previews = new Map<string, boolean>();
  let queued = 0;
  for (const r of due) {
    for (const user of r.event.recipients) {
      if (!previews.has(user)) previews.set(user, await d.preview(user));
      const words = reminderWords(r.event, previews.get(user)!);
      const ok = await d.queue({ user_id: user, kind: 'reminder', ...words, data: { t: 'event', id: r.event.id }, dedupe: r.key });
      if (ok) queued++;
    }
  }
  return queued;
}

/** Send what is waiting. A row that Expo cannot take stays for the next run; one with nowhere to go is closed. */
export async function sendDue(d: Deps, limit = 200): Promise<Pick<Counts, 'sent' | 'delivered_to' | 'failed' | 'dead_tokens'>> {
  const rows = await d.claim(limit);
  const out = { sent: 0, delivered_to: 0, failed: 0, dead_tokens: 0 };
  if (rows.length === 0) return out;

  const devices = await d.devices([...new Set(rows.map((r) => r.user_id))]);
  const byUser = new Map<string, string[]>();
  for (const dev of devices) byUser.set(dev.user_id, [...(byUser.get(dev.user_id) ?? []), dev.expo_push_token]);

  const plan: { row: Row; msg: Message }[] = [];
  for (const row of rows) {
    const tokens = byUser.get(row.user_id) ?? [];
    if (tokens.length === 0) { await d.markSent(row.id, [], 'no_device'); out.sent++; continue; }
    for (const to of tokens) plan.push({ row, msg: { to, title: row.title, ...(row.body ? { body: row.body } : {}), data: row.data, sound: 'default', priority: 'high', ...(row.kind === 'call_incoming' ? { channelId: 'calls', ttl: 45 } : { channelId: 'default' }) } });
  }

  const stored = new Map<string, Stored[]>();
  const failed = new Map<string, string>();
  const dead = new Set<string>();
  for (const batch of chunk(plan, EXPO_BATCH)) {
    let tickets: Ticket[];
    try {
      tickets = await d.send(batch.map((b) => b.msg));
      if (tickets.length !== batch.length) throw new Error('ticket_count_mismatch');
    } catch (e) {
      for (const b of batch) failed.set(b.row.id, e instanceof Error ? e.message.slice(0, 200) : 'send_failed');
      continue;
    }
    batch.forEach((b, i) => {
      const t = tickets[i];
      if (!t) return;
      const list = stored.get(b.row.id) ?? [];
      if (t.status === 'ok') list.push({ token: b.msg.to, id: t.id });
      else {
        const err = t.details?.error ?? t.message ?? 'error';
        list.push({ token: b.msg.to, error: err.slice(0, 80) });
        if (t.details?.error === 'DeviceNotRegistered') dead.add(b.msg.to);
      }
      stored.set(b.row.id, list);
    });
  }

  for (const [id, list] of stored) {
    if (failed.has(id)) continue;                                // part of it did not go: try the whole row again
    const anyOk = list.some((s) => s.id);
    await d.markSent(id, list, anyOk ? null : list.map((s) => s.error).join(',').slice(0, 300));
    out.sent++; out.delivered_to += list.filter((s) => s.id).length;
  }
  for (const [id, error] of failed) { await d.markFailed(id, error); out.failed++; }
  if (dead.size) { await d.disable([...dead]); out.dead_tokens += dead.size; }
  return out;
}

/** Ask Expo whether the phones' own services took the notifications. A token they report as gone is switched off. */
export async function checkReceipts(d: Deps, limit = 300): Promise<{ receipts_checked: number; dead_tokens: number }> {
  const now = d.now();
  const rows = await d.awaitingReceipts(new Date(now.getTime() - RECEIPT_AFTER_MINUTES * 60000), new Date(now.getTime() - RECEIPT_GIVE_UP_HOURS * 3600000), limit);
  if (rows.length === 0) return { receipts_checked: 0, dead_tokens: 0 };
  const tokenOf = new Map<string, string>();
  for (const r of rows) for (const t of r.tickets) if (t.id) tokenOf.set(t.id, t.token);
  const dead = new Set<string>();
  const checked: string[] = [];
  const doneRows = new Set(rows.map((r) => r.id));
  for (const ids of chunk([...tokenOf.keys()], 1000)) {
    let got: Record<string, Receipt>;
    try { got = await d.receipts(ids); } catch { return { receipts_checked: 0, dead_tokens: 0 }; }   // try again next run
    for (const [id, r] of Object.entries(got)) {
      if (r.status === 'error' && r.details?.error === 'DeviceNotRegistered' && tokenOf.has(id)) dead.add(tokenOf.get(id)!);
    }
  }
  for (const id of doneRows) checked.push(id);
  if (dead.size) await d.disable([...dead]);
  await d.markChecked(checked);
  return { receipts_checked: checked.length, dead_tokens: dead.size };
}

export async function runPush(d: Deps): Promise<Counts> {
  const queued = await queueReminders(d);
  const s = await sendDue(d);
  const r = await checkReceipts(d);
  return { queued, ...s, receipts_checked: r.receipts_checked, dead_tokens: s.dead_tokens + r.dead_tokens };
}
