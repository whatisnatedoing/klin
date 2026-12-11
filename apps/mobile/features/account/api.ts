import { supabase } from '@/lib/supabase';
import type { LeaveRelationshipResult } from '@klin/types';

export async function leaveSpace() {
  const { data, error } = await supabase.rpc('leave_relationship');
  return { data: data as LeaveRelationshipResult | null, error };
}

/** Ask for the account to be deleted. The Edge Function also signs the person out everywhere. */
export async function requestDeletion(): Promise<{ ok: true; scheduledFor: string } | { ok: false; code: string }> {
  const { data, error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
  if (!error && data?.ok) return { ok: true, scheduledFor: data.scheduled_for as string };
  // A non-2xx answer arrives as an error whose context is the response; its body carries our machine code.
  let code = 'server_error';
  const ctx = (error as { context?: Response } | null)?.context;
  if (ctx && typeof ctx.json === 'function') {
    try { code = (await ctx.json()).error ?? code; } catch { /* keep the generic code */ }
  } else if (data && data.ok === false) code = data.error ?? code;
  return { ok: false, code };
}

export async function restoreAccount() {
  const { error } = await supabase.rpc('cancel_account_deletion');
  return { error };
}

export async function setAnalyticsConsent(on: boolean, version: string) {
  const { error } = on
    ? await supabase.rpc('record_consent', { p_kind: 'analytics', p_version: version })
    : await supabase.rpc('withdraw_consent', { p_kind: 'analytics' });
  return { error };
}
