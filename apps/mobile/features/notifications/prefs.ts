// What a person asked to be told about. Stored as true/false switches in user_preferences.notifications.
// A switch that was never set means on, except "preview", which means off: the words of a message do not travel through
// Apple or Google unless the person said so. The database checks the same shape.
export const PREF_KEYS = ['messages', 'reminders', 'activity', 'preview'] as const;
export type PrefKey = (typeof PREF_KEYS)[number];
export type Prefs = Record<PrefKey, boolean>;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function readPrefs(raw: unknown): Prefs {
  const o = isObject(raw) ? raw : {};
  return { messages: o.messages !== false, reminders: o.reminders !== false, activity: o.activity !== false, preview: o.preview === true };
}

/** The object to save after changing one switch: the known switches only, so nothing else can slip in. */
export function withPref(raw: unknown, key: PrefKey, value: boolean): Partial<Record<PrefKey, boolean>> {
  const o = isObject(raw) ? raw : {};
  const out: Partial<Record<PrefKey, boolean>> = {};
  for (const k of PREF_KEYS) if (typeof o[k] === 'boolean') out[k] = o[k] as boolean;
  out[key] = value;
  return out;
}

export const PREF_COPY: { key: PrefKey; label: string; hint: string }[] = [
  { key: 'messages', label: 'Messages', hint: 'When your partner sends you a message.' },
  { key: 'reminders', label: 'Reminders', hint: 'The reminders you set on calendar events.' },
  { key: 'activity', label: 'Calendar, memories and more', hint: 'A new shared event, a memory, an answer to today’s question, a check-in or a diary entry your partner shares, a comment on your entry, a letter arriving, something added to or ticked off your bucket list, or a song shared with you.' },
];
export const PREVIEW_COPY = {
  label: 'Show the words',
  off: 'Notifications say who it is from and what happened, like “Ada sent you a message”. Not what it says.',
  on: 'Notifications include the message, the event name or the memory title. They pass through Apple or Google on the way to your phone.',
};
