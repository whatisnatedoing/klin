// Whether this build can receive push at all, and the one place the notifications library is loaded.
// Expo Go cannot receive remote notifications, the iOS simulator has no push service, and a build with no Expo project id has no
// address to register. In each case the app says so plainly; it never crashes or pretends.
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Device from 'expo-device';

export type PushBlock = 'expo_go' | 'simulator' | 'no_project';

export function projectId(): string | null {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  return extra?.eas?.projectId ?? Constants.easConfig?.projectId ?? null;
}

export function pushBlock(): PushBlock | null {
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return 'expo_go';
  if (!Device.isDevice) return 'simulator';
  if (!projectId()) return 'no_project';
  return null;
}

type Notifications = typeof import('expo-notifications');
let loaded: Promise<Notifications> | null = null;

/** The notifications library, or null where push cannot work. Loaded on first use so Expo Go never touches it. */
export async function notifications(): Promise<Notifications | null> {
  if (pushBlock() === 'expo_go') return null;                       // importing it there only logs an error
  loaded ??= import('expo-notifications');
  try { return await loaded; } catch { loaded = null; return null; }
}
