import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchLocationStatus, fetchPartnerPosition, giveLocationConsent, requestSharing, respondToRequest, setSharing, withdrawLocationConsent } from './api';
import { forgetPosition, publishNow } from './phone';
import { LOCATION_CONSENT_VERSION, PARTNER_POLL_MS, PUBLISH_EVERY_MS, deriveState, shouldPublish } from './state';
import type { LocationReply } from './types';

const KEY = ['location'] as const;

/** Where things stand: your switch, your partner's, and any request. No coordinates. Looked at again whenever Klin comes back to the front. */
export function useLocationStatus(enabled: boolean) {
  const qc = useQueryClient();
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void qc.invalidateQueries({ queryKey: KEY }); });
    return () => sub.remove();
  }, [qc]);
  return useQuery({
    queryKey: [...KEY, 'status'], enabled, staleTime: 15_000,
    // While you are sharing, keep an eye on whether your partner still is: that is what decides whether anything is sent.
    refetchInterval: (q) => (q.state.data?.i_share ? PARTNER_POLL_MS : false),
    queryFn: async () => { const { status, error } = await fetchLocationStatus(); if (error) throw error; return status; },
  });
}

/** Your partner's latest position, refreshed every 30 seconds while this is in use (the map open). Empty when there is nothing to show. */
export function usePartnerPosition(enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, 'partner'], enabled, staleTime: 10_000, gcTime: 0,
    refetchInterval: PARTNER_POLL_MS, refetchIntervalInBackground: false,
    queryFn: async () => { const { position, error } = await fetchPartnerPosition(); if (error) throw error; return position; },
  });
}

type Outcome = { reply: LocationReply | null; error: { message?: string } | null };

/** Every action ends the same way: look at the status and the partner's position again. */
function useAction<A>(run: (arg: A) => Promise<Outcome>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (arg: A) => {
      const { reply, error } = await run(arg);
      if (error) throw error;
      return reply;
    },
    onSettled: () => { void qc.invalidateQueries({ queryKey: KEY }); },
  });
}

/** Agree to share, then ask. The agreement is recorded first so the request is never made without it. */
export function useAsk() {
  return useAction(async () => {
    const c = await giveLocationConsent(LOCATION_CONSENT_VERSION);
    if (c.error) return { reply: null, error: c.error };
    return requestSharing();
  });
}

/** Say yes (agreeing first) or no to your partner's request. */
export function useRespond() {
  return useAction(async (accept: boolean) => {
    if (accept) {
      const c = await giveLocationConsent(LOCATION_CONSENT_VERSION);
      if (c.error) return { reply: null, error: c.error };
    }
    return respondToRequest(accept);
  });
}

/** Your own switch. Off deletes your stored position straight away. */
export function useSwitch() {
  return useAction(async (on: boolean) => {
    if (!on) forgetPosition();
    const r = await setSharing(on);
    return r;
  });
}

export function useWithdraw() {
  return useAction(async () => {
    forgetPosition();
    const { error } = await withdrawLocationConsent();
    return { reply: null, error };
  });
}

/** True while Klin is in the foreground. Nothing is sent from the background. */
export function useAppActive() {
  const [active, setActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setActive(s === 'active'));
    return () => sub.remove();
  }, []);
  return active;
}

/**
 * Sends this phone's position every minute, but only while Klin is open and you are both sharing. Mounted once for a signed-in person.
 * It sends on the first tick as well, so the map has something to show the moment you open it.
 */
export function useLocationPublisher(enabled: boolean) {
  const active = useAppActive();
  const status = useLocationStatus(enabled);
  const go = enabled && shouldPublish(status.data, active);
  useEffect(() => {
    if (!go) return;
    void publishNow();
    const t = setInterval(() => { void publishNow(); }, PUBLISH_EVERY_MS);
    return () => clearInterval(t);
  }, [go]);
  return deriveState(status.data);
}
