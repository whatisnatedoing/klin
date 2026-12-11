import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { notifications } from '@/lib/push';
import { currentStatus, registerThisDevice, turnOff, turnOn } from './device';
import { PREF_KEYS, readPrefs, withPref, type PrefKey } from './prefs';
import { showsWhileOpen, targetFor } from './route';
import type { PushStatus } from './status';

const SIX_HOURS = 6 * 3600_000;

/** What this phone can do about notifications right now. Re-checked when the person comes back from the phone's settings. */
export function usePushStatus() {
  const [status, setStatus] = useState<PushStatus>({ kind: 'loading' });
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => setStatus(await currentStatus()), []);
  useEffect(() => {
    void refresh();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void refresh(); });
    return () => sub.remove();
  }, [refresh]);
  const run = async (f: () => Promise<PushStatus>) => { setBusy(true); try { setStatus(await f()); } finally { setBusy(false); } };
  return { status, busy, turnOn: () => run(turnOn), turnOff: () => run(turnOff), refresh };
}

/** Keep this phone's address current for the signed-in person: at start, and when the app comes back after a long while. */
export function useRegisterDevice(enabled: boolean) {
  const last = useRef(0);
  useEffect(() => {
    if (!enabled) return;
    const go = () => { if (Date.now() - last.current < SIX_HOURS) return; last.current = Date.now(); void registerThisDevice(); };
    go();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') go(); });
    return () => sub.remove();
  }, [enabled]);
}

/** Opens the right screen when a notification is tapped, including the one that launched the app. */
export function useOpenFromNotification(enabled: boolean) {
  const router = useRouter();
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let remove: (() => void) | undefined;
    const handled = new Set<string>();
    (async () => {
      const N = await notifications();
      if (!N || cancelled) return;
      N.setNotificationHandler({
        handleNotification: async (n) => {
          const show = showsWhileOpen(n.request.content.data);
          return { shouldShowBanner: show, shouldShowList: show, shouldPlaySound: false, shouldSetBadge: false };
        },
      });
      const open = (r: { notification: { request: { identifier: string; content: { data?: unknown } } } }) => {
        const id = r.notification.request.identifier;
        const target = targetFor(r.notification.request.content.data);
        if (!target || handled.has(id)) return;
        handled.add(id);
        router.push(target);
      };
      const first = await N.getLastNotificationResponseAsync();
      if (first && !cancelled) open(first);
      const sub = N.addNotificationResponseReceivedListener(open);
      remove = () => sub.remove();
    })();
    return () => { cancelled = true; remove?.(); };
  }, [enabled, router]);
}

/** The person's notification switches. A change shows at once and is put back if it does not save. */
export function usePrefs(userId: string | undefined) {
  const qc = useQueryClient();
  const key = ['notification-prefs', userId];
  const q = useQuery({
    queryKey: key, enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.from('user_preferences').select('notifications').eq('user_id', userId!).maybeSingle();
      if (error) throw error;
      return (data as { notifications?: unknown } | null)?.notifications ?? {};
    },
  });
  const [error, setError] = useState<string | null>(null);
  const set = async (k: PrefKey, value: boolean) => {
    if (!userId) return;
    const before = q.data ?? {};
    const next = withPref(before, k, value);
    qc.setQueryData(key, next);
    setError(null);
    const { error: err } = await supabase.from('user_preferences').update({ notifications: next }).eq('user_id', userId);
    if (err) { qc.setQueryData(key, before); setError('That did not save. Check your connection and try again.'); }
  };
  return { prefs: readPrefs(q.data), loaded: q.isSuccess, failed: q.isError, error, set, keys: PREF_KEYS };
}
