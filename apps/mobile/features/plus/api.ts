import { supabase } from '@/lib/supabase';
import type { MyPlan, PlanLimits } from './state';

export async function fetchMyPlan(relationshipId: string) {
  const { data, error } = await supabase.rpc('my_plan', { p_relationship: relationshipId });
  const row = (Array.isArray(data) ? data[0] : data) as (Omit<MyPlan, 'memory_used_bytes' | 'memory_limit_bytes'> & { memory_used_bytes: number | string; memory_limit_bytes: number | string }) | undefined;
  // Postgres sends bigint as a number or a string depending on size; both are well inside what a number holds exactly.
  return { plan: row ? ({ ...row, memory_used_bytes: Number(row.memory_used_bytes), memory_limit_bytes: Number(row.memory_limit_bytes) } as MyPlan) : null, error };
}
export async function fetchLimits() {
  const { data, error } = await supabase.from('plan_limits').select('plan, memory_storage_mb, albums_max, recap_days_max, ai_messages_per_day');
  return { rows: (data ?? []) as PlanLimits[], error };
}
