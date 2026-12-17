// This phone's position. Foreground only: nothing here starts a background task, and nothing asks for "always".
import * as Location from 'expo-location';
import { publishPosition } from './api';
import { validPoint } from './state';
import type { OwnPosition } from './types';

/** Asks the system for "while using the app". Call it only from a tap, so the person knows why it is asking. */
export async function askForPermission(): Promise<'granted' | 'denied'> {
  try {
    const r = await Location.requestForegroundPermissionsAsync();
    return r.granted ? 'granted' : 'denied';
  } catch { return 'denied'; }
}

export async function hasPermission(): Promise<boolean> {
  try { return (await Location.getForegroundPermissionsAsync()).granted; } catch { return false; }
}

async function current(): Promise<OwnPosition | null> {
  try {
    const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    if (!validPoint(p.coords.latitude, p.coords.longitude)) return null;
    return { lat: p.coords.latitude, lng: p.coords.longitude, accuracyM: p.coords.accuracy ?? null };
  } catch { return null; }
}

let inFlight: Promise<OwnPosition | null> | null = null;
let last: { at: number; position: OwnPosition } | null = null;

/**
 * Reads this phone's position and sends it. Does nothing without permission (it never asks), and not more than once every 20 seconds, which is
 * also what the database allows. Returns the position so the map can show you, or null. A failure is silent: the next tick tries again.
 */
export function publishNow(): Promise<OwnPosition | null> {
  if (inFlight) return inFlight;
  if (last && Date.now() - last.at < 20_000) return Promise.resolve(last.position);
  inFlight = (async () => {
    if (!(await hasPermission())) return null;
    const position = await current();
    if (!position) return null;
    last = { at: Date.now(), position };
    try { await publishPosition(position); } catch { /* try again on the next tick */ }
    return position;
  })().finally(() => { inFlight = null; });
  return inFlight;
}

/** Forget the last position held in memory. Called when sharing stops. */
export function forgetPosition() { last = null; }

