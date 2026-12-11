import type { CalendarEventRow, EventKind, EventRepeat, EventVisibility, RsvpStatus } from '@klin/types';
import { supabase } from '@/lib/supabase';
import { remindValue } from './schedule';

const COLS = 'id, relationship_id, author_id, visibility, kind, title, description, location, all_day, starts_on, ends_on, start_time, end_time, timezone, recurrence, remind_before_minutes, created_at, updated_at, event_responses ( user_id, status )';

/** Everything that touches [from, to], plus every repeating event, since a repeat can land in any range after it begins. Private events of your partner never come back: the database does not return them. */
export async function fetchEvents(from: string, to: string) {
  const { data, error } = await supabase.from('calendar_events').select(COLS)
    .or(`recurrence.not.is.null,and(starts_on.lte.${to},ends_on.gte.${from})`)
    .order('starts_on', { ascending: true }).limit(1000);
  return { rows: (data ?? []) as unknown as CalendarEventRow[], error };
}

export async function fetchEvent(id: string) {
  const { data, error } = await supabase.from('calendar_events').select(COLS).eq('id', id).maybeSingle();
  return { row: (data as unknown as CalendarEventRow | null) ?? null, error };
}

export type EventFields = {
  visibility: EventVisibility; kind: EventKind; title: string; description: string | null; location: string | null; allDay: boolean;
  startsOn: string; endsOn: string; startTime: string | null; endTime: string | null; timezone: string; repeat: EventRepeat | null; remind: number | null;
};
const columns = (f: EventFields) => ({
  visibility: f.visibility, kind: f.kind, title: f.title, description: f.description, location: f.location, all_day: f.allDay,
  starts_on: f.startsOn, ends_on: f.endsOn, start_time: f.allDay ? null : f.startTime, end_time: f.allDay ? null : f.endTime,
  timezone: f.timezone, recurrence: f.repeat, remind_before_minutes: remindValue(f.remind, f.allDay),
});

/** The id is made on the phone, so a retry after a dropped connection is safe: saving the same id twice is refused, and that counts as saved. */
export async function saveEvent(id: string, relationshipId: string, userId: string, f: EventFields) {
  const { error } = await supabase.from('calendar_events').insert({ id, relationship_id: relationshipId, author_id: userId, ...columns(f) });
  return { error: (error as { code?: string } | null)?.code === '23505' ? null : error };
}

export async function updateEvent(id: string, f: EventFields) {
  const { error } = await supabase.from('calendar_events').update(columns(f)).eq('id', id);
  return { error };
}

export async function deleteEvent(id: string) {
  const { error } = await supabase.from('calendar_events').delete().eq('id', id);
  return { error };
}

/** Sets your answer. A first answer is an insert and a change is an update, because the database lets you change nothing but the status. */
export async function answerEvent(event: CalendarEventRow, userId: string, status: RsvpStatus) {
  const change = () => supabase.from('event_responses').update({ status }).eq('event_id', event.id).eq('user_id', userId).select('user_id');
  const first = await change();
  if (first.error) return { error: first.error };
  if (first.data && first.data.length > 0) return { error: null };
  const { error } = await supabase.from('event_responses').insert({ event_id: event.id, relationship_id: event.relationship_id, user_id: userId, status });
  if ((error as { code?: string } | null)?.code === '23505') return { error: (await change()).error };      // answered on another phone a moment ago
  return { error };
}
