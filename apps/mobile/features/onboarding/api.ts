import { supabase } from '@/lib/supabase';
import { LEGAL_VERSION } from '@/lib/legal';

export async function finishOnboarding(input: { firstName: string; birthday: string; analytics: boolean }) {
  // Terms and privacy are required and use the legal version. The optional one (analytics) is recorded only when switched on.
  const consents: [string, string][] = [['terms', LEGAL_VERSION], ['privacy', LEGAL_VERSION], ...(input.analytics ? [['analytics', LEGAL_VERSION] as [string, string]] : [])];
  for (const [kind, version] of consents) {
    const { error } = await supabase.rpc('record_consent', { p_kind: kind, p_version: version });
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
