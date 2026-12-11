// Product analytics, only ever started after the person says yes (the optional switch on the last onboarding screen, or
// in Profile later). Without that, nothing here touches the network: capture() returns at the first line.
//   * a fixed list of events, each with a fixed shape: no free text, no names, no message or memory content
//   * no autocapture, no screen recording, no app lifecycle events
//   * the only identity is the random account id, never an email or a name
import { PostHog } from 'posthog-react-native';
import { env } from './env';

export type AnalyticsEvent =
  | { name: 'app_opened' }
  | { name: 'invite_created' }
  | { name: 'invite_shared'; via: 'share_sheet' | 'copy' }
  | { name: 'invite_accepted' }
  | { name: 'space_left'; as: 'inviter_cancelled' | 'ended' }
  | { name: 'account_deletion_requested' };

let client: PostHog | null = null;

export function setAnalytics(userId: string | null) {
  if (!userId || !env.posthogKey) {
    if (client) { client.optOut(); void client.reset(); }
    client = null;
    return;
  }
  if (!client) {
    client = new PostHog(env.posthogKey, {
      host: env.posthogHost,
      captureAppLifecycleEvents: false,
      enableSessionReplay: false,
      flushAt: 10,
      flushInterval: 30000,
    });
  }
  void client.optIn();
  client.identify(userId);
}

export function track(event: AnalyticsEvent) {
  if (!client) return;
  const { name, ...props } = event;
  client.capture(name, props);
}
