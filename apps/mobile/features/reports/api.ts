import { supabase } from '@/lib/supabase';
import { buildEvidence, cleanNote, outcomeOf, type Outcome, type ReportReasonKey, type ReportTarget } from './state';

export type ReportInput = { target: ReportTarget; reason: ReportReasonKey; note: string };

/** Sends one report through create_report. The evidence is built here from the target, so what the person saw in the preview is what goes. */
export async function createReport(i: ReportInput): Promise<{ outcome: Outcome; error: { message?: string } | null }> {
  const { evidence } = buildEvidence(i.target);
  const { data, error } = await supabase.rpc('create_report', {
    p_relationship: i.target.relationshipId, p_kind: i.target.kind, p_target: i.target.targetId,
    p_reason: i.reason, p_note: cleanNote(i.note), p_evidence: evidence,
  });
  if (error) return { outcome: { state: 'failed' }, error };
  return { outcome: outcomeOf(data), error: null };
}
