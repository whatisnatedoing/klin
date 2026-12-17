// One call to OpenAI Chat Completions. No Deno-only imports, so it is tested with a fake `fetch`.
//
//   * A timeout on every attempt.
//   * A 4xx is final: our request or our key is wrong, and asking again will not change that. (429 is reported as "busy".)
//   * A 5xx, a dropped connection or a timeout is tried once more, after a short pause, and then given up on.
//   * Nothing about the request or the response is logged here or returned in an error: only a kind.
import { replyFrom, tokensFrom } from './assistant.ts';

export type OpenAIResult =
  | { ok: true; text: string; tokensIn: number; tokensOut: number }
  | { ok: false; kind: 'busy' | 'rejected' | 'unavailable' | 'empty' };

export type OpenAIDeps = {
  fetch: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  timeoutMs?: number;
};

export const OPENAI_URL = 'https://api.openai.com/v1/chat/completions';

export async function callOpenAI(apiKey: string, body: unknown, d: OpenAIDeps): Promise<OpenAIResult> {
  const sleep = d.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const timeoutMs = d.timeoutMs ?? 20_000;
  const payload = JSON.stringify(body);

  for (let attempt = 0; attempt < 2; attempt++) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const res = await d.fetch(OPENAI_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
        body: payload,
        signal: ctl.signal,
      });
      if (res.status >= 500) throw new Error('upstream_5xx');            // retried once below
      if (res.status === 429) return { ok: false, kind: 'busy' };
      if (res.status >= 400) return { ok: false, kind: 'rejected' };
      const json = await res.json();
      const text = replyFrom(json);
      if (text === null || text.trim() === '') return { ok: false, kind: 'empty' };
      return { ok: true, text, ...tokensFrom(json) };
    } catch {
      if (attempt === 1) return { ok: false, kind: 'unavailable' };
      await sleep(400);
    } finally {
      clearTimeout(timer);
    }
  }
  return { ok: false, kind: 'unavailable' };
}
