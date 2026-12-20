/**
 * Content forms: what the curated banks accept. These mirror the table checks behind admin_upsert_daily_question and admin_upsert_date_idea
 * (supabase/migrations/20261128000100_daily_questions.sql and 20261202000100_bucket_list.sql). The database stays the real gate; checking here gives a
 * specific message beside the field instead of a generic refusal. Pure, so it is tested.
 */
export const QUESTION_KINDS = ['question', 'gratitude', 'reflection', 'activity'] as const;
export const QUESTION_CATEGORIES = ['us', 'memories', 'little things', 'dreams', 'ordinary days', 'play', 'gratitude', 'growing', 'together'] as const;
export const DATE_CATEGORIES = ['at_home', 'outdoors', 'budget', 'long_distance', 'movie_night', 'cooking', 'games', 'conversation', 'weekend', 'special_occasion'] as const;
export const TIERS = ['free', 'plus'] as const;

export const QUESTION_BODY = { min: 8, max: 200 } as const;
export const IDEA_TITLE = { min: 1, max: 80 } as const;
export const IDEA_DESCRIPTION = { min: 1, max: 400 } as const;

export const QUESTION_KIND_LABEL: Record<(typeof QUESTION_KINDS)[number], string> = { question: 'Question', gratitude: 'Gratitude', reflection: 'Reflection', activity: 'Activity' };
export const TIER_LABEL: Record<(typeof TIERS)[number], string> = { free: 'Free', plus: 'Plus' };
export const DATE_CATEGORY_LABEL: Record<(typeof DATE_CATEGORIES)[number], string> = {
  at_home: 'At home', outdoors: 'Outdoors', budget: 'On a budget', long_distance: 'Long distance', movie_night: 'Movie night', cooking: 'Cooking',
  games: 'Games', conversation: 'Conversation', weekend: 'Weekend', special_occasion: 'Special occasion',
};

export type FieldErrors = Record<string, string>;
export type Checked<T> = { ok: true; value: T } | { ok: false; errors: FieldErrors };

export type QuestionInput = { id: string | null; kind: string; body: string; category: string; tier: string; locale: string; active: boolean };
export type IdeaInput = { id: string | null; title: string; description: string; category: string; tier: string; long_distance_friendly: boolean; active: boolean };

const LOCALE = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Raw = { get(name: string): FormDataEntryValue | null };
const text = (f: Raw, k: string) => String(f.get(k) ?? '').trim();
const isIn = (list: readonly string[], v: string) => list.includes(v);
const length = (s: string) => [...s].length; // characters, as Postgres counts them, not UTF-16 units

function range(label: string, s: string, r: { min: number; max: number }): string | null {
  const n = length(s);
  if (n < r.min) return r.min === 1 ? `${label} cannot be empty.` : `${label} needs at least ${r.min} characters.`;
  if (n > r.max) return `${label} can be at most ${r.max} characters (it is ${n}).`;
  return null;
}

function idOf(f: Raw, errors: FieldErrors): string | null {
  const id = text(f, 'id');
  if (id === '') return null;
  if (!UUID.test(id)) { errors.form = 'That item id is not valid.'; return null; }
  return id;
}

export function validateQuestion(f: Raw): Checked<QuestionInput> {
  const errors: FieldErrors = {};
  const id = idOf(f, errors);
  const kind = text(f, 'kind'), body = text(f, 'body'), category = text(f, 'category'), tier = text(f, 'tier'), locale = text(f, 'locale') || 'en';
  const e = range('The question', body, QUESTION_BODY);
  if (e) errors.body = e;
  if (!isIn(QUESTION_KINDS, kind)) errors.kind = 'Choose a type.';
  if (!isIn(QUESTION_CATEGORIES, category)) errors.category = 'Choose a category.';
  if (!isIn(TIERS, tier)) errors.tier = 'Choose free or Plus.';
  if (!LOCALE.test(locale)) errors.locale = 'Use a language code such as en.';
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { id, kind, body, category, tier, locale, active: f.get('active') === 'on' } };
}

export function validateIdea(f: Raw): Checked<IdeaInput> {
  const errors: FieldErrors = {};
  const id = idOf(f, errors);
  const title = text(f, 'title'), description = text(f, 'description'), category = text(f, 'category'), tier = text(f, 'tier');
  const t = range('The title', title, IDEA_TITLE);
  if (t) errors.title = t;
  const d = range('The description', description, IDEA_DESCRIPTION);
  if (d) errors.description = d;
  if (!isIn(DATE_CATEGORIES, category)) errors.category = 'Choose a category.';
  if (!isIn(TIERS, tier)) errors.tier = 'Choose free or Plus.';
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { id, title, description, category, tier, long_distance_friendly: f.get('long_distance_friendly') === 'on', active: f.get('active') === 'on' } };
}
