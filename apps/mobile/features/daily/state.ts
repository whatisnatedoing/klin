// Daily question: what state it is in and what to call it. No network, no screens, so it is all testable.
export type Today = {
  prompt_id: string; prompt_on: string; kind: 'question' | 'gratitude' | 'reflection' | 'activity'; body: string; category: string;
  i_answered: boolean; partner_answered: boolean;
};

/** yours: you have not answered yet (your partner may have). waiting: you have, they have not. both: both are in, shown side by side. */
export type Phase = 'yours' | 'waiting' | 'both';
export const phaseOf = (t: Pick<Today, 'i_answered' | 'partner_answered'>): Phase => (!t.i_answered ? 'yours' : t.partner_answered ? 'both' : 'waiting');

export const ANSWER_MAX = 1000;
export function answerProblem(text: string): string | null {
  const t = text.trim();
  if (t.length === 0) return 'Write something first, even a few words.';
  if (t.length > ANSWER_MAX) return `That is ${t.length - ANSWER_MAX} characters too long. The limit is ${ANSWER_MAX}.`;
  return null;
}

/** The short line that says where things stand, from the person's point of view. */
export function statusLine(phase: Phase, partnerName: string, partnerAnswered: boolean): string {
  if (phase === 'both') return 'Both answered';
  if (phase === 'waiting') return `Waiting for ${partnerName}`;
  return partnerAnswered ? `${partnerName} has answered` : 'Your turn';
}

/** The small label above the question. Activities are things to do, so they say so. */
export const kindWord = (kind: Today['kind']): string => ({ question: 'Today’s question', gratitude: 'Today, be grateful', reflection: 'Today, look inward', activity: 'Today, do this together' })[kind];

/** The question is the headline, so it sets in the display size unless it is long enough to need the smaller one. */
export const questionSize = (body: string): { fontSize: number; lineHeight: number } => (body.length > 74 ? { fontSize: 30, lineHeight: 36 } : body.length > 48 ? { fontSize: 34, lineHeight: 39 } : { fontSize: 40, lineHeight: 44 });

// History ------------------------------------------------------------------------------------------------------------------------------
export type HistoryRow = {
  id: string; prompt_on: string;
  daily_questions: { body: string; kind: Today['kind'] } | null;
  question_responses: { user_id: string; body: string }[];
};
export type HistoryItem = { id: string; on: string; body: string; mine: string; theirs: string | null };

/** Earlier questions you answered, newest first, with your partner's answer where both are in. The question for today is not history yet. */
export function toHistory(rows: HistoryRow[], meId: string, today: string): HistoryItem[] {
  return rows
    .filter((r) => r.prompt_on < today && r.daily_questions)
    .map((r) => {
      const mine = r.question_responses.find((a) => a.user_id === meId)?.body ?? null;
      const theirs = r.question_responses.find((a) => a.user_id !== meId)?.body ?? null;
      return mine === null ? null : { id: r.id, on: r.prompt_on, body: r.daily_questions!.body, mine, theirs };
    })
    .filter((x): x is HistoryItem => x !== null)
    .sort((a, b) => (a.on < b.on ? 1 : a.on > b.on ? -1 : 0));
}
