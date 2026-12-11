import { supabase } from '@/lib/supabase';
import { LEGAL_VERSION } from '@/lib/legal';

export async function finishOnboarding(input: { firstName: string; birthday: string; analytics: boolean }) {
  const consents = ['terms', 'privacy', ...(input.analytics ? ['analytics'] : [])];
  for (const kind of consents) {
    const { error } = await supabase.rpc('record_consent', { p_kind: kind, p_version: LEGAL_VERSION });
    if (error) return { error };
  }
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const { error } = await supabase.rpc('complete_onboarding', {
    p_first_name: input.firstName,
    p_date_of_birth: input.birthday,
    p_timezone: timezone,
    p_locale: 'en-GB',
  });
  return { error };
}
