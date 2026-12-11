// Crash reporting. It sends stack traces and device basics, never what people write or who they are:
//   * no personal data attached (sendDefaultPii off, no user object), no screenshots, no view hierarchy
//   * breadcrumbs for network calls and console output are dropped, since URLs and logs can carry ids and text
//   * off entirely in development and when no DSN is configured
import * as Sentry from '@sentry/react-native';
import { env } from './env';

let started = false;

export function startCrashReporting() {
  if (started || !env.sentryDsn || __DEV__) return;
  started = true;
  Sentry.init({
    dsn: env.sentryDsn,
    sendDefaultPii: false,
    attachScreenshot: false,
    attachViewHierarchy: false,
    tracesSampleRate: 0,
    enableAutoSessionTracking: true,
    beforeBreadcrumb: (b) => (b.category === 'console' || b.category === 'xhr' || b.category === 'fetch' || b.category === 'ui.input' ? null : b),
    beforeSend: (event) => {
      delete event.user;
      delete event.request;
      return event;
    },
  });
}

export const wrapRoot = Sentry.wrap;

/** Report a failure we caught. Takes an Error only, so there is no slot for a message body or a name. */
export function reportError(error: unknown) {
  if (!started) return;
  Sentry.captureException(error instanceof Error ? error : new Error('non_error_thrown'));
}
