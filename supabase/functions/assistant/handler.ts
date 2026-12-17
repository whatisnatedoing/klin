// assistant: one message in, one short reply out. Private to the person asking.
//
// Order, and why:
//   1  who is asking (their token), and is the assistant switched on for them and are they in a space
//   2  burst limit, then read anything they attached AS THEM (row level security decides; their own items only)
//   3  ai_reserve: takes one message from today's allowance and stores the question, atomically
//   4  the distress backstop: such a message is never forwarded; the reply is fixed
//   5  OpenAI (timeout, no retry on 4xx, one retry on 5xx), then ai_complete; if it failed, ai_release gives the message back
//
// Nothing a person wrote, attached or was told is ever logged here. Logs carry a short code and nothing else.
import type { SupabaseClient } from '@supabase/supabase-js';
import { fail, json } from '../_shared/http.ts';
import {
  buildMessages, buildOpenAIRequest, detectDistress, DISTRESS_REPLY, fitAttachments, parseRequest, REQUEST_BYTES_MAX, remaining, shapeReply,
  type Turn,
} from '../_shared/assistant.ts';
import { loadAttachments } from '../_shared/assistant_attach.ts';
import { callOpenAI } from '../_shared/openai.ts';

export type Env = { apiKey: string | undefined; model: string | undefined };
export type Deps = {
  user: (req: Request) => SupabaseClient;
  admin: () => SupabaseClient;
  env: () => Env;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  timeoutMs?: number;
};

type Reserved = { conversation_id: string; message_id: string; used: number; daily_limit: number; history: Turn[] };

// What ai_reserve says, as the app should hear it.
const RESERVE_ERRORS: Record<string, [string, number]> = {
  assistant_off: ['assistant_off', 403],
  not_in_space: ['not_in_space', 403],
  limit_reached: ['limit_reached', 429],
  not_found: ['not_found', 404],
  invalid_message: ['bad_request', 400],
  invalid_context: ['bad_request', 400],
};

export async function handle(req: Request, d: Deps): Promise<Response> {
  if (req.method !== 'POST') return fail('method_not_allowed', 405);
  const env = d.env();
  if (!env.apiKey || !env.model) { console.error('assistant: OPENAI_API_KEY or OPENAI_MODEL is not set'); return fail('assistant_not_set_up', 503); }

  // 1. Who is asking.
  const sb = d.user(req);
  const { data: auth } = await sb.auth.getUser();
  const me = auth?.user?.id;
  if (!me) return fail('not_signed_in', 401);

  let raw: unknown;
  try {
    const buf = await req.arrayBuffer();
    if (buf.byteLength > REQUEST_BYTES_MAX) return fail('bad_request', 413);
    raw = JSON.parse(new TextDecoder().decode(buf));
  } catch { return fail('bad_request', 400); }
  const parsed = parseRequest(raw);
  if (!parsed.ok) return fail(parsed.error, 400);
  const { conversationId, message, attachments: refs } = parsed.value;

  // Switched on, and in a space. (ai_reserve checks both again; this stops us reading attachments for someone who cannot use it.)
  const { data: prefs, error: prefsError } = await sb.from('user_preferences').select('ai_enabled').eq('user_id', me).maybeSingle();
  if (prefsError) return fail('try_again', 503);
  if (!prefs?.ai_enabled) return fail('assistant_off', 403);
  const { data: space, error: spaceError } = await sb.rpc('my_relationship_id');
  if (spaceError) return fail('try_again', 503);
  if (!space) return fail('not_in_space', 403);

  // 2. Burst limit, then the attachments.
  const admin = d.admin();
  const { data: rateOk, error: rateError } = await admin.rpc('ai_rate_ok', { p_user: me });
  if (rateError) return fail('try_again', 503);
  if (rateOk !== true) return fail('slow_down', 429);

  let context = null as { label: string; text: string }[] | null;
  if (refs.length) {
    try {
      const loaded = await loadAttachments(sb, me, refs);
      if (!loaded) return fail('attachment_not_found', 404);
      context = fitAttachments(loaded);
      if (!context.length) return fail('attachment_not_found', 404);
    } catch { return fail('try_again', 503); }
  }

  // The backstop reads what was typed and what was attached.
  const distress = detectDistress(message, ...(context ?? []).map((a) => a.text));

  // 3. One message from the allowance, and the question stored.
  const { data: rows, error: reserveError } = await admin.rpc('ai_reserve', { p_user: me, p_conversation: conversationId, p_body: message, p_context: context });
  if (reserveError) {
    const known = RESERVE_ERRORS[reserveError.message];
    // Someone in distress who has used up the day is still answered, kindly. It costs nothing and nothing is stored.
    if (distress && reserveError.message === 'limit_reached') {
      return json({ ok: true, safety: true, stored: false, conversation_id: conversationId, message_id: null, reply: { id: null, body: DISTRESS_REPLY }, remaining: 0 });
    }
    if (known) return fail(known[0], known[1]);
    console.error('assistant reserve failed', { code: reserveError.code });
    return fail('try_again', 503);
  }
  const r = (Array.isArray(rows) ? rows[0] : rows) as Reserved | undefined;
  if (!r) return fail('try_again', 503);
  const left = remaining(r.used, r.daily_limit);

  const release = async () => { try { await admin.rpc('ai_release', { p_user: me, p_message: r.message_id }); } catch { /* the day's count heals with the next call */ } };
  const complete = async (body: string, tin: number, tout: number) => {
    const { data, error } = await admin.rpc('ai_complete', { p_user: me, p_message: r.message_id, p_reply: body, p_tokens_in: tin, p_tokens_out: tout });
    return error ? null : (data as string);
  };

  // Anything unexpected from here on still gives the message back: a reserved message is never left spent without a reply.
  try {
    // 4. The backstop: not forwarded, answered with the fixed message.
    if (distress) {
      const id = await complete(DISTRESS_REPLY, 0, 0);
      if (!id) { await release(); return json({ ok: true, safety: true, stored: false, conversation_id: r.conversation_id, message_id: null, reply: { id: null, body: DISTRESS_REPLY }, remaining: left + 1 }); }
      return json({ ok: true, safety: true, stored: true, conversation_id: r.conversation_id, message_id: r.message_id, reply: { id, body: DISTRESS_REPLY }, remaining: left });
    }

    // 5. The model.
    const result = await callOpenAI(env.apiKey, buildOpenAIRequest(env.model, buildMessages(r.history ?? [], message, context ?? [])), {
      fetch: d.fetch ?? fetch, ...(d.sleep ? { sleep: d.sleep } : {}), ...(d.timeoutMs ? { timeoutMs: d.timeoutMs } : {}),
    });
    if (!result.ok) {
      await release();
      console.error('assistant provider failed', { kind: result.kind });
      return result.kind === 'busy' ? fail('busy', 503) : fail('assistant_unavailable', 502);
    }

    const shaped = shapeReply(result.text);
    const id = await complete(shaped.text, result.tokensIn, result.tokensOut);
    if (!id) { await release(); console.error('assistant complete failed'); return fail('try_again', 503); }
    return json({ ok: true, safety: false, stored: true, conversation_id: r.conversation_id, message_id: r.message_id, reply: { id, body: shaped.text }, remaining: left });
  } catch {
    await release();
    console.error('assistant failed unexpectedly');
    return fail('try_again', 503);
  }
}
