import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { AppState as RNAppState } from 'react-native';
import { focusManager, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Session } from '@supabase/supabase-js';
import { useState } from 'react';
import { READ_ONLY_DAYS, type ProfilePrivateRow, type ProfileRow, type RelationshipStatus } from '@klin/types';
import { supabase } from '@/lib/supabase';
import { setAnalytics, track } from '@/lib/analytics';
import { useAuthFlow } from '@/lib/auth-flow';
import { useThemePreference, type ThemePreference } from '@/lib/theme-preference';
import { deriveState, isWritable, type AppState, type EndedSpace, type SpaceInfo } from './state';

type Value = {
  state: AppState;
  session: Session | null;
  profile: ProfileRow | null;
  priv: ProfilePrivateRow | null;
  space: SpaceInfo;
  endedSpace: EndedSpace;
  /** False while you are only reading an ended space: nothing can be added, changed or sent. */
  writable: boolean;
  analyticsOn: boolean;
  refresh: () => Promise<void>;
};
const Ctx = createContext<Value | null>(null);

async function loadMe(userId: string) {
  const [p, pp, m, prefs, last] = await Promise.all([
    supabase.from('profiles').select('id, first_name, avatar_path, timezone, locale').eq('id', userId).maybeSingle(),
    supabase.from('profile_private').select('user_id, date_of_birth, onboarded_at, deletion_requested_at, deletion_scheduled_for').eq('user_id', userId).maybeSingle(),
    supabase.from('relationship_members').select('relationship_id, nickname_for_partner, relationships ( id, status, started_on, long_distance_mode )').eq('user_id', userId).is('left_at', null).maybeSingle(),
    supabase.from('user_preferences').select('analytics_consent, theme').eq('user_id', userId).maybeSingle(),
    supabase.from('relationship_members').select('relationship_id, relationships ( id, status, ended_at )').eq('user_id', userId).not('left_at', 'is', null).order('left_at', { ascending: false }).limit(1).maybeSingle(),
  ]);
  const firstError = p.error ?? pp.error ?? m.error;
  if (firstError) throw firstError;

  let space: SpaceInfo = null;
  const rel = m.data?.relationships as unknown as { id: string; status: RelationshipStatus; started_on: string | null; long_distance_mode: boolean } | null | undefined;
  if (rel) {
    const partner = await supabase.from('relationship_members').select('user_id').eq('relationship_id', rel.id).neq('user_id', userId).is('left_at', null).maybeSingle();
    let partnerName: string | null = null;
    let partnerAvatarPath: string | null = null;
    let partnerTimezone: string | null = null;
    const partnerId = partner.data?.user_id ?? null;
    if (partnerId) {
      const pr = await supabase.from('profiles').select('first_name, avatar_path, timezone').eq('id', partnerId).maybeSingle();
      partnerName = pr.data?.first_name ?? null;
      partnerTimezone = (pr.data as { timezone?: string } | null)?.timezone ?? null;
      partnerAvatarPath = pr.data?.avatar_path ?? null;
    }
    const partnerNickname = (m.data as { nickname_for_partner?: string | null } | null)?.nickname_for_partner ?? null;
    space = { id: rel.id, status: rel.status, partnerName, startedOn: rel.started_on ?? null, partnerId, partnerAvatarPath, partnerNickname, longDistance: !!rel.long_distance_mode, partnerTimezone };
    // Only while long-distance mode is on: keep your own time zone current, so your partner sees the right time after you travel. Best effort.
    const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (rel.long_distance_mode && here && (p.data as { timezone?: string } | null)?.timezone !== here) {
      void supabase.from('profiles').update({ timezone: here }).eq('id', userId).then(() => undefined);
    }
  }
  let endedSpace: EndedSpace = null;
  const gone = last.data?.relationships as unknown as { id: string; status: RelationshipStatus; ended_at: string | null } | null | undefined;
  if (!space && gone?.status === 'ended' && gone.ended_at) {
    const readOnlyUntil = new Date(new Date(gone.ended_at).getTime() + READ_ONLY_DAYS * 86_400_000);
    if (readOnlyUntil.getTime() > Date.now()) {
      const other = await supabase.from('relationship_members').select('user_id').eq('relationship_id', gone.id).neq('user_id', userId).maybeSingle();
      const pr = other.data?.user_id ? await supabase.from('profiles').select('first_name').eq('id', other.data.user_id).maybeSingle() : null;
      endedSpace = { endedAt: gone.ended_at, readOnlyUntil: readOnlyUntil.toISOString(), partnerName: pr?.data?.first_name ?? null };
      space = { id: gone.id, status: 'ended', partnerName: pr?.data?.first_name ?? null, startedOn: null, partnerId: other.data?.user_id ?? null, partnerAvatarPath: null, partnerNickname: null };
    }
  }
  return {
    endedSpace,
    profile: (p.data as ProfileRow | null) ?? null,
    priv: (pp.data as ProfilePrivateRow | null) ?? null,
    space,
    analyticsOn: (prefs.data as { analytics_consent?: string } | null)?.analytics_consent === 'granted',
    theme: (((prefs.data as { theme?: string } | null)?.theme) ?? 'system') as ThemePreference,
  };
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [booted, setBooted] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setBooted(true); });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      if (!next) { qc.clear(); useThemePreference.getState().set('system'); }   // nothing from the last person may linger in memory
    });
    return () => sub.subscription.unsubscribe();
  }, [qc]);

  // Refetch when the app comes back to the foreground.
  useEffect(() => {
    const sub = RNAppState.addEventListener('change', (s) => focusManager.setFocused(s === 'active'));
    return () => sub.remove();
  }, []);

  const recovering = useAuthFlow((s) => s.recovering);
  const userId = session?.user.id ?? null;
  const me = useQuery({
    queryKey: ['me', userId],
    queryFn: () => loadMe(userId!),
    enabled: !!userId,
    // While waiting for a partner to join, look every few seconds; otherwise only when something changes.
    refetchInterval: (q) => (q.state.data?.space?.status === 'pending' ? 5000 : false),
  });

  const state: AppState = !booted ? 'loading' : deriveState({
    hasSession: !!session && !recovering,
    loaded: !!me.data || (me.isError && !me.isFetching),
    priv: me.data?.priv ?? null,
    space: me.data?.space ?? null,
  });

  const savedTheme = me.data?.theme;
  useEffect(() => { if (savedTheme) useThemePreference.getState().set(savedTheme); }, [savedTheme]);

  const analyticsOn = me.data?.analyticsOn ?? false;
  useEffect(() => {
    setAnalytics(analyticsOn ? userId : null);
    if (analyticsOn) track({ name: 'app_opened' });
  }, [analyticsOn, userId]);

  const refresh = useCallback(async () => { await qc.invalidateQueries({ queryKey: ['me'] }); }, [qc]);

  const value = useMemo<Value>(() => ({
    state, session, profile: me.data?.profile ?? null, priv: me.data?.priv ?? null, space: me.data?.space ?? null, endedSpace: me.data?.endedSpace ?? null, writable: isWritable(state), analyticsOn, refresh,
  }), [state, session, me.data, analyticsOn, refresh]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): Value {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSession outside SessionProvider');
  return v;
}
