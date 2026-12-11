// The real database and the real Expo, behind the `Deps` that the sender uses.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Deps, Message, Receipt, Row, Stored, Ticket } from './push.ts';
import type { ReminderEvent } from './reminders.ts';

const SEND_URL = 'https://exp.host/--/api/v2/push/send';
const RECEIPTS_URL = 'https://exp.host/--/api/v2/push/getReceipts';

const must = <T>(r: { data: T | null; error: { message: string } | null }, what: string): T => {
  if (r.error) throw new Error(`${what}:${r.error.message.slice(0, 120)}`);
  return (r.data ?? ([] as unknown)) as T;
};
const ok = (r: { error: { message: string } | null }, what: string) => { if (r.error) throw new Error(`${what}:${r.error.message.slice(0, 120)}`); };

export function depsFrom(db: SupabaseClient, expoToken?: string, fetcher: typeof fetch = fetch): Deps {
  const headers: Record<string, string> = { 'content-type': 'application/json', accept: 'application/json', 'accept-encoding': 'gzip, deflate' };
  if (expoToken) headers.authorization = `Bearer ${expoToken}`;
  const post = async (url: string, body: unknown) => {
    const res = await fetcher(url, { method: 'POST', headers, body: JSON.stringify(body) });
    if (!res.ok) throw new Error(`expo_${res.status}`);
    return (await res.json()) as { data?: unknown };
  };
  return {
    now: () => new Date(),
    candidates: async (from, to) => must(await db.rpc('reminder_candidates', { p_from: from, p_to: to }), 'candidates') as ReminderEvent[],
    preview: async (userId) => Boolean((await db.rpc('push_preview', { p_user: userId })).data),
    queue: async (p) => {
      const r = await db.rpc('queue_push', { p_user: p.user_id, p_kind: p.kind, p_title: p.title, p_body: p.body, p_data: p.data, p_dedupe: p.dedupe, p_send_at: new Date().toISOString() });
      ok(r, 'queue');
      return r.data === true;
    },
    claim: async (limit) => must(await db.rpc('claim_push', { p_limit: limit }), 'claim') as Row[],
    devices: async (ids) => must(await db.rpc('push_devices', { p_users: ids }), 'devices') as { user_id: string; expo_push_token: string }[],
    send: async (messages: Message[]) => {
      const body = await post(SEND_URL, messages);
      return (body.data ?? []) as Ticket[];
    },
    markSent: async (id, tickets: Stored[], error) => ok(await db.from('push_outbox').update({ sent_at: new Date().toISOString(), tickets, last_error: error }).eq('id', id), 'mark_sent'),
    markFailed: async (id, error) => ok(await db.from('push_outbox').update({ last_error: error.slice(0, 300) }).eq('id', id), 'mark_failed'),
    disable: async (tokens) => ok(await db.rpc('disable_push_tokens', { p_tokens: tokens }), 'disable'),
    awaitingReceipts: async (olderThan, newerThan, limit) =>
      must(await db.from('push_outbox').select('id, tickets').not('tickets', 'is', null).is('receipts_checked_at', null)
        .lte('sent_at', olderThan.toISOString()).gte('sent_at', newerThan.toISOString()).limit(limit), 'awaiting') as { id: string; tickets: Stored[] }[],
    receipts: async (ids) => ((await post(RECEIPTS_URL, { ids })).data ?? {}) as Record<string, Receipt>,
    markChecked: async (ids) => { if (ids.length) ok(await db.from('push_outbox').update({ receipts_checked_at: new Date().toISOString() }).in('id', ids), 'mark_checked'); },
  };
}
