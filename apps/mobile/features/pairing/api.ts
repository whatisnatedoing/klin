import { supabase } from '@/lib/supabase';
import type { AcceptInvitationResult, CreateInvitationResult, PreviewInvitationResult } from '@klin/types';

export async function createInvitation() {
  const { data, error } = await supabase.rpc('create_invitation');
  return { data: data as CreateInvitationResult | null, error };
}
export async function previewInvitation(code: string) {
  const { data, error } = await supabase.rpc('preview_invitation', { p_code: code });
  return { data: data as PreviewInvitationResult | null, error };
}
export async function acceptInvitation(code: string) {
  const { data, error } = await supabase.rpc('accept_invitation', { p_code: code });
  return { data: data as AcceptInvitationResult | null, error };
}
