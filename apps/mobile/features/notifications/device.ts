// This phone's side of notifications: asking permission, registering the address Expo gave it, and forgetting it again.
// Permission is only ever asked for when the person turns notifications on. Never at launch.
import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { notifications, projectId, pushBlock } from '@/lib/push';
import { supabase } from '@/lib/supabase';
import { statusFrom, type Permission, type PushStatus } from './status';

const OPT_OUT = 'klin.push.off';
const NUDGE = 'klin.push.nudge';
let token: string | null = null;

const read = async (k: string) => { try { return (await SecureStore.getItemAsync(k)) === '1'; } catch { return false; } };
const write = async (k: string, on: boolean) => { try { if (on) await SecureStore.setItemAsync(k, '1'); else await SecureStore.deleteItemAsync(k); } catch { /* the flag is a convenience */ } };

export const nudgeDismissed = () => read(NUDGE);
export const dismissNudge = () => write(NUDGE, true);

export async function permission(): Promise<Permission> {
  const N = await notifications();
  if (!N) return 'undetermined';
  const s = (await N.getPermissionsAsync()).status;
  return s === 'granted' ? 'granted' : s === 'denied' ? 'denied' : 'undetermined';
}

export async function currentStatus(): Promise<PushStatus> {
  const block = pushBlock();
  if (block) return statusFrom({ block, permission: null, optedOut: false });
  return statusFrom({ block: null, permission: await permission(), optedOut: await read(OPT_OUT) });
}

async function ensureChannel() {
  const N = await notifications();
  if (N && Platform.OS === 'android') {
    await N.setNotificationChannelAsync('default', { name: 'Klin', importance: N.AndroidImportance.DEFAULT });
    await N.setNotificationChannelAsync('calls', { name: 'Calls', importance: N.AndroidImportance.MAX, vibrationPattern: [0, 500, 300, 500], lockscreenVisibility: N.AndroidNotificationVisibility.PUBLIC });
  }
}

/** Register this phone's address with the person's account. Does nothing, quietly, unless permission is already given and they have not switched it off. */
export async function registerThisDevice(): Promise<'ok' | 'skipped' | 'failed'> {
  try {
    if (pushBlock() || (await read(OPT_OUT)) || (await permission()) !== 'granted') return 'skipped';
    const N = await notifications();
    const id = projectId();
    if (!N || !id) return 'skipped';
    await ensureChannel();
    const t = (await N.getExpoPushTokenAsync({ projectId: id })).data;
    const { error } = await supabase.rpc('register_device', {
      p_token: t, p_platform: Platform.OS === 'ios' ? 'ios' : 'android', p_app_version: Constants.expoConfig?.version ?? null, p_os_version: String(Platform.Version).slice(0, 40),
    });
    if (error) return 'failed';
    token = t;
    return 'ok';
  } catch {
    return 'failed';
  }
}

/** The person turns notifications on here: ask the phone if it has not been asked, then register. */
export async function turnOn(): Promise<PushStatus> {
  await write(OPT_OUT, false);
  const N = await notifications();
  if (N && (await permission()) === 'undetermined') { await ensureChannel(); await N.requestPermissionsAsync(); }
  await registerThisDevice();
  return currentStatus();
}

/** The person turns them off here. The phone stops being a place Klin can send to. */
export async function turnOff(): Promise<PushStatus> {
  await write(OPT_OUT, true);
  await forgetThisDevice();
  return currentStatus();
}

/** Remove this phone's address from the account (sign out, or turning off). Best effort, and never holds anything up for long. */
export async function forgetThisDevice(): Promise<void> {
  const t = token;
  if (!t) return;
  token = null;
  const gone = supabase.from('devices').delete().eq('expo_push_token', t).then(() => undefined, () => undefined);
  await Promise.race([gone, new Promise<void>((r) => setTimeout(r, 1500))]);
}
