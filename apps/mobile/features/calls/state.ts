// Calls: what state a call is in, what to say about it, and when to give up ringing. No network, no screens.

export type CallKind = 'audio' | 'video';
export type CallStatus = 'ringing' | 'answered' | 'declined' | 'cancelled' | 'missed' | 'ended';
export type CallRow = {
  id: string; relationship_id: string; caller_id: string; callee_id: string; kind: CallKind; status: CallStatus;
  created_at: string; answered_at: string | null; ended_at: string | null;
};

/** The caller's phone stops ringing after this and marks the call missed. The database refuses before 30 seconds. */
export const RING_GIVE_UP_MS = 40_000;
/** A call still marked ringing after this is treated as missed everywhere, even if nobody has settled it yet. */
export const RING_STALE_MS = 60_000;

/** What the call is, as far as anyone can tell right now. A "ringing" call a minute old has already been missed. */
export function effectiveStatus(c: Pick<CallRow, 'status' | 'created_at'>, nowMs: number): CallStatus {
  if (c.status === 'ringing' && nowMs - Date.parse(c.created_at) >= RING_STALE_MS) return 'missed';
  return c.status;
}

export const isLive = (c: Pick<CallRow, 'status' | 'created_at'>, nowMs: number): boolean => {
  const s = effectiveStatus(c, nowMs);
  return s === 'ringing' || s === 'answered';
};

export const amCaller = (c: Pick<CallRow, 'caller_id'>, meId: string): boolean => c.caller_id === meId;

/** The call ringing for you right now, if there is one. */
export function incomingFor(calls: CallRow[], meId: string, nowMs: number): CallRow | null {
  return calls.find((c) => c.callee_id === meId && effectiveStatus(c, nowMs) === 'ringing') ?? null;
}

/** Seconds a call lasted once answered. Null if it was never answered. */
export function talkSeconds(c: Pick<CallRow, 'answered_at' | 'ended_at'>, nowMs?: number): number | null {
  if (!c.answered_at) return null;
  const end = c.ended_at ? Date.parse(c.ended_at) : nowMs;
  if (end === undefined) return null;
  return Math.max(0, Math.round((end - Date.parse(c.answered_at)) / 1000));
}

/** 4:07, or 1:02:09 for a long one. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  return `${h > 0 ? `${h}:` : ''}${mm}:${String(r).padStart(2, '0')}`;
}

/** A short spoken length for the history list: "4 min", "under a minute". */
export function lengthWords(seconds: number): string {
  if (seconds < 60) return 'under a minute';
  const m = Math.round(seconds / 60);
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ''}`.trim() : `${m} min`;
}

const noun = (k: CallKind) => (k === 'video' ? 'video call' : 'voice call');
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** One line for the history list, from the point of view of the person reading it. */
export function historyLine(c: CallRow, meId: string, nowMs: number): string {
  const s = effectiveStatus(c, nowMs);
  const mine = amCaller(c, meId);
  if (s === 'answered' || s === 'ended') { const t = talkSeconds(c, s === 'ended' ? undefined : nowMs); return t === null ? cap(noun(c.kind)) : `${cap(noun(c.kind))}, ${lengthWords(t)}`; }
  if (s === 'missed') return mine ? `${cap(noun(c.kind))}, no answer` : `Missed ${noun(c.kind)}`;
  if (s === 'declined') return mine ? `${cap(noun(c.kind))}, declined` : `Declined ${noun(c.kind)}`;
  if (s === 'cancelled') return mine ? `Cancelled ${noun(c.kind)}` : `Missed ${noun(c.kind)}`;
  return mine ? `Calling` : `Incoming ${noun(c.kind)}`;
}

/** A missed call from your partner is the one worth a different look. */
export const wasMissedByMe = (c: CallRow, meId: string, nowMs: number): boolean => {
  const s = effectiveStatus(c, nowMs);
  return c.callee_id === meId && (s === 'missed' || s === 'cancelled');
};

/** What the call screen says it is, for the one big line. */
export type Phase = 'calling' | 'incoming' | 'connecting' | 'live' | 'over';
export function phaseOf(c: CallRow, meId: string, nowMs: number, joined: boolean): Phase {
  const s = effectiveStatus(c, nowMs);
  if (s === 'ringing') return amCaller(c, meId) ? 'calling' : 'incoming';
  if (s === 'answered') return joined ? 'live' : 'connecting';
  return 'over';
}

/** Why a call ended, in words for the screen it ended on. */
export function overWords(c: CallRow, meId: string, nowMs: number, partner: string): string {
  const s = effectiveStatus(c, nowMs), mine = amCaller(c, meId);
  switch (s) {
    case 'declined': return mine ? `${partner} could not talk right now.` : 'You declined the call.';
    case 'cancelled': return mine ? 'You cancelled the call.' : `${partner} stopped calling.`;
    case 'missed': return mine ? `${partner} did not answer.` : `You missed ${partner}'s call.`;
    case 'ended': { const t = talkSeconds(c); return t === null ? 'The call has ended.' : `The call lasted ${lengthWords(t)}.`; }
    default: return 'The call has ended.';
  }
}

/** Calls need the development build: Expo Go does not carry the native audio and video code. */
export const NEEDS_BUILD = 'Calls need the Klin development build. They cannot run in Expo Go.';
