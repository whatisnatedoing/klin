import { supabase } from '@/lib/supabase';
import { isActivity, type Activity, type StreakStatus } from './state';

export async function fetchStreak(relationshipId: string, today: string): Promise<{ row: StreakStatus | null; error: unknown }> {
  const { data, error } = await supabase.rpc('streak_status', { p_relationship: relationshipId, p_today: today });
  const r = ((data ?? []) as Record<string, unknown>[])[0];
  if (!r) return { row: null, error };
  return {
    error,
    row: {
      mine: !!r.mine, partner: !!r.partner, counts: ((r.counts as string[]) ?? []).filter(isActivity), grace_days: Number(r.grace_days ?? 1),
      paused_from: (r.paused_from as string | null) ?? null, paused_until: (r.paused_until as string | null) ?? null,
      current_run: Number(r.current_run ?? 0), best_run: Number(r.best_run ?? 0), counted_today: !!r.counted_today, recent: ((r.recent as string[]) ?? []),
      needs_both: !!r.needs_both, mine_today: typeof r.mine_today === 'boolean' ? r.mine_today : null, partner_today: typeof r.partner_today === 'boolean' ? r.partner_today : null,
    },
  };
}

export async function setOptin(relationshipId: string, userId: string, on: boolean): Promise<{ error: unknown }> {
  if (on) {
    const have = await supabase.from('streak_optins').select('user_id').eq('relationship_id', relationshipId).eq('user_id', userId).maybeSingle();
    if (have.error || have.data) return { error: have.error };
    const { error } = await supabase.from('streak_optins').insert({ relationship_id: relationshipId, user_id: userId });
    return { error };
  }
  const { error } = await supabase.from('streak_optins').delete().eq('relationship_id', relationshipId).eq('user_id', userId);
  return { error };
}

export type StreakSettings = { counts: Activity[]; grace_days: number; needs_both: boolean; paused_from: string | null; paused_until: string | null };
/** Updates the couple's settings, creating the row the first time. An update first, because the table only lets the app write the settings, not the key. */
export async function saveSettings(relationshipId: string, s: StreakSettings): Promise<{ error: unknown }> {
  const upd = await supabase.from('streak_settings').update(s).eq('relationship_id', relationshipId).select('relationship_id');
  if (upd.error) return { error: upd.error };
  if ((upd.data ?? []).length > 0) return { error: null };
  const { error } = await supabase.from('streak_settings').insert({ relationship_id: relationshipId, ...s });
  return { error };
}
