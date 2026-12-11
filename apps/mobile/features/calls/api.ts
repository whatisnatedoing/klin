import { supabase } from '@/lib/supabase';
import { uuidv4 } from '@/lib/uuid';
import type { CallKind, CallRow } from './state';

const COLS = 'id, relationship_id, caller_id, callee_id, kind, status, created_at, answered_at, ended_at';

export async function startCall(relationshipId: string, kind: CallKind) {
  const id = uuidv4();
  const { data, error } = await supabase.rpc('start_call', { p_id: id, p_relationship: relationshipId, p_kind: kind });
  return { id, call: (data ?? null) as CallRow | null, error };
}
const one = async (fn: 'answer_call' | 'end_call' | 'miss_call', id: string) => {
  const { data, error } = await supabase.rpc(fn, { p_id: id });
  return { call: (data ?? null) as CallRow | null, error };
};
export const answerCall = (id: string) => one('answer_call', id);
export const endCall = (id: string) => one('end_call', id);
export const missCall = (id: string) => one('miss_call', id);

export async function fetchCalls() {
  const { data, error } = await supabase.from('calls').select(COLS).order('created_at', { ascending: false }).limit(50);
  return { rows: (data ?? []) as CallRow[], error };
}
export async function fetchCall(id: string) {
  const { data, error } = await supabase.from('calls').select(COLS).eq('id', id).maybeSingle();
  return { row: (data ?? null) as CallRow | null, error };
}

/** The ticket and address for the call's room. The server only signs it for the two of you, and only while the call is going. */
export async function fetchRoomToken(callId: string): Promise<{ url: string; token: string; kind: CallKind } | { error: 'not_set_up' | 'not_answered' | 'call_over' | 'failed' }> {
  const { data, error } = await supabase.functions.invoke('call-token', { body: { call_id: callId } });
  if (error) {
    const status = (error as { context?: { status?: number } }).context?.status;
    if (status === 503) return { error: 'not_set_up' };
    if (status === 409) return { error: 'not_answered' };
    return { error: 'failed' };
  }
  const d = data as { url?: string; token?: string; kind?: CallKind } | null;
  return d?.url && d.token ? { url: d.url, token: d.token, kind: d.kind ?? 'audio' } : { error: 'failed' };
}
