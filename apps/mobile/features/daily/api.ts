import { supabase } from '@/lib/supabase';
import type { HistoryRow, Today } from './state';

export async function fetchToday(relationshipId: string, on: string) {
  const { data, error } = await supabase.rpc('todays_prompt', { p_relationship: relationshipId, p_on: on });
  return { row: ((data ?? []) as Today[])[0] ?? null, error };
}

export type Answer = { id: string; user_id: string; body: string; answered_at: string };

/** Your answer, and your partner's too once you have answered (the database decides that, not this function). */
export async function fetchAnswers(promptId: string) {
  const { data, error } = await supabase.from('question_responses').select('id, user_id, body, answered_at').eq('prompt_id', promptId);
  return { rows: (data ?? []) as Answer[], error };
}

/** Save your answer: a new one, or a reworded one while your partner has not answered. */
export async function saveAnswer(input: { promptId: string; relationshipId: string; userId: string; body: string; existingId: string | null }) {
  const body = input.body.trim();
  if (input.existingId) return supabase.from('question_responses').update({ body }).eq('id', input.existingId);
  return supabase.from('question_responses').insert({ prompt_id: input.promptId, relationship_id: input.relationshipId, user_id: input.userId, body });
}

export async function fetchHistory(limit = 60) {
  const { data, error } = await supabase
    .from('relationship_prompts')
    .select('id, prompt_on, daily_questions(body, kind), question_responses(user_id, body)')
    .order('prompt_on', { ascending: false })
    .limit(limit);
  return { rows: (data ?? []) as unknown as HistoryRow[], error };
}
