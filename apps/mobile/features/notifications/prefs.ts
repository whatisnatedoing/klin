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

const isMinute = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 1439;

/** What is kept when saving: the known switches, and the quiet hours when they are valid. Anything else is dropped. */
function known(raw: unknown): Record<string, boolean | number> {
  const o = isObject(raw) ? raw : {};
  const out: Record<string, boolean | number> = {};
  for (const k of [...PREF_KEYS, 'quiet'] as const) if (typeof o[k] === 'boolean') out[k] = o[k] as boolean;
  for (const k of ['quiet_from', 'quiet_to'] as const) if (isMinute(o[k])) out[k] = o[k] as number;
  return out;
}

/** The object to save after changing one switch: the known switches only, so nothing else can slip in. */
export function withPref(raw: unknown, key: PrefKey, value: boolean): Partial<Record<PrefKey, boolean>> {
  return { ...known(raw), [key]: value } as Partial<Record<PrefKey, boolean>>;
}

// Quiet hours: notifications are kept back between two times on the person's own clock, and go out when it ends. Off unless switched on.
// Times are minutes after midnight. The database holds the same rules, and a call that is ringing is never held.
export type Quiet = { on: boolean; from: number; to: number };
export const QUIET_DEFAULT = { from: 22 * 60, to: 7 * 60 } as const;
export const QUIET_STEP = 30;

export function readQuiet(raw: unknown): Quiet {
  const o = isObject(raw) ? raw : {};
  return { on: o.quiet === true, from: isMinute(o.quiet_from) ? o.quiet_from : QUIET_DEFAULT.from, to: isMinute(o.quiet_to) ? o.quiet_to : QUIET_DEFAULT.to };
}

/** The object to save after changing quiet hours. Both times are saved together with the switch, so what is shown is what is stored. */
export function withQuiet(raw: unknown, change: Partial<Quiet>): Record<string, boolean | number> {
  const q = { ...readQuiet(raw), ...change };
  return { ...known(raw), quiet: q.on, quiet_from: q.from, quiet_to: q.to };
}

/** One step later or earlier, going round the clock. */
export const stepMinutes = (m: number, dir: 1 | -1): number => (((m + dir * QUIET_STEP) % 1440) + 1440) % 1440;

/** 22:00 as "10:00 pm". */
export function timeLabel(m: number): string {
  const h = Math.floor(m / 60), min = m % 60;
  return `${h % 12 === 0 ? 12 : h % 12}:${String(min).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

/** The line under the switch. */
export function quietLine(q: Quiet): string {
  if (!q.on) return 'Keep notifications back at night. They are sent when it ends.';
  if (q.from === q.to) return 'The two times are the same, so nothing is held.';
  return `Held from ${timeLabel(q.from)} until ${timeLabel(q.to)}. Calls still ring.`;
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
