// Metro replaces process.env.EXPO_PUBLIC_* at build time, but only for the literal expression, so each one is read by
// name rather than through a loop.
// The Android Google Maps key for "Where we are" is not here: it must be in the native manifest, so it is GOOGLE_MAPS_ANDROID_API_KEY at build time
// (see app.config.ts), not an EXPO_PUBLIC_ value, and the app only learns whether it was set (Constants.expoConfig.extra.mapsAndroid).
const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

export const env = {
  supabaseUrl: url,
  supabaseAnonKey: anonKey,
  webUrl: (process.env.EXPO_PUBLIC_WEB_URL ?? '').replace(/\/$/, ''),
  sentryDsn: process.env.EXPO_PUBLIC_SENTRY_DSN ?? '',
  posthogKey: process.env.EXPO_PUBLIC_POSTHOG_KEY ?? '',
  posthogHost: process.env.EXPO_PUBLIC_POSTHOG_HOST || 'https://eu.i.posthog.com',
  /** RevenueCat public SDK keys (safe to ship in the app). Without them the Plus screen shows what Plus is but cannot sell it. */
  revenueCatIos: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY ?? '',
  revenueCatAndroid: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY ?? '',
  /** False when the app has nowhere to talk to; the root layout then shows a plain setup message instead of crashing. */
  configured: /^https:\/\/.+/.test(url) && anonKey.length > 20,
} as const;
