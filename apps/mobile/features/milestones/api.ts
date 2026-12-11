import { supabase } from '@/lib/supabase';
import { isMilestoneKind, isTimelineKind, TIMELINE_PAGE, type Milestone, type MilestoneKind, type TimelineRow } from './state';

const COLS = 'id, author_id, kind, title, note, on_date, repeats_yearly, created_at';
const tidy = (r: Milestone): Milestone => ({ ...r, kind: isMilestoneKind(r.kind) ? r.kind : 'custom' });

export async function fetchMilestones(): Promise<{ rows: Milestone[]; error: unknown }> {
  const { data, error } = await supabase.from('milestones').select(COLS).order('on_date', { ascending: true }).limit(100);
  return { rows: ((data ?? []) as Milestone[]).map(tidy), error };
}
export async function fetchMilestone(id: string): Promise<{ row: Milestone | null; error: unknown }> {
  const { data, error } = await supabase.from('milestones').select(COLS).eq('id', id).maybeSingle();
  return { row: data ? tidy(data as Milestone) : null, error };
}

export type SaveMilestone = { id: string | null; relationshipId: string; userId: string; kind: MilestoneKind; title: string; note: string; on_date: string; repeats_yearly: boolean };
export async function saveMilestone(p: SaveMilestone): Promise<{ id: string | null; error: unknown }> {
  const note = p.note.trim() || null;
  if (p.id) {
    const { error } = await supabase.from('milestones').update({ kind: p.kind, title: p.title.trim(), note, on_date: p.on_date, repeats_yearly: p.repeats_yearly }).eq('id', p.id);
    return { id: p.id, error };
  }
  const { data, error } = await supabase.from('milestones')
    .insert({ relationship_id: p.relationshipId, author_id: p.userId, kind: p.kind, title: p.title.trim(), note, on_date: p.on_date, repeats_yearly: p.repeats_yearly }).select('id').single();
  return { id: (data as { id: string } | null)?.id ?? null, error };
}
export const deleteMilestone = (id: string) => supabase.from('milestones').delete().eq('id', id);

export async function fetchTimeline(relationshipId: string, offset: number): Promise<{ rows: TimelineRow[]; error: unknown }> {
  const { data, error } = await supabase.rpc('timeline', { p_relationship: relationshipId, p_limit: TIMELINE_PAGE, p_offset: offset });
  const rows = ((data ?? []) as TimelineRow[]).filter((r) => isTimelineKind(r.kind));
  return { rows, error };
}
