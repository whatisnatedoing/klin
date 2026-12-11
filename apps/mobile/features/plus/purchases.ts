// The store side of Plus, through RevenueCat. Loaded only when needed, because it carries native code that Expo Go does not have.
// What this reports is never trusted for access: the app asks the database (my_plan), which hears about every purchase from RevenueCat's webhook.
import { Platform } from 'react-native';
import { env } from '@/lib/env';
import { inExpoGo } from '@/lib/native';
import { canSell, type PurchaseResult } from './state';

type RC = typeof import('react-native-purchases');
let ready: Promise<RC['default'] | null> | null = null;
let identified: string | null = null;

export const storeKey = (): { ios: string; android: string } => ({ ios: env.revenueCatIos, android: env.revenueCatAndroid });
export const sellable = (): boolean => canSell(storeKey(), Platform.OS === 'ios' ? 'ios' : 'android', inExpoGo());

async function sdk(): Promise<RC['default'] | null> {
  if (!sellable()) return null;
  ready ??= import('react-native-purchases').then((m) => m.default).catch(() => null);
  return ready;
}

/** Tell RevenueCat who this is, using our own user id, which is what its webhook sends back to us. Safe to call again. */
export async function identify(userId: string | null): Promise<void> {
  const P = await sdk();
  if (!P) return;
  try {
    if (userId && identified !== userId) {
      if (identified === null && !(await P.isConfigured())) P.configure({ apiKey: Platform.OS === 'ios' ? env.revenueCatIos : env.revenueCatAndroid, appUserID: userId });
      else await P.logIn(userId);
      identified = userId;
    } else if (!userId && identified) {
      await P.logOut();
      identified = null;
    }
  } catch { /* Plus simply stays unavailable until the next try */ }
}

export type Offer = { id: string; title: string; price: string; period: string; trial: string | null; pkg: unknown };

/** What the store is selling right now, with the store's own prices. Nothing about price lives in this app. */
export async function offers(): Promise<Offer[] | null> {
  const P = await sdk();
  if (!P) return null;
  try {
    const o = await P.getOfferings();
    return (o.current?.availablePackages ?? []).map((p) => ({
      id: p.identifier, title: p.product.title, price: p.product.priceString,
      period: p.packageType === 'ANNUAL' ? 'a year' : p.packageType === 'MONTHLY' ? 'a month' : p.packageType === 'WEEKLY' ? 'a week' : '',
      trial: p.product.introPrice && p.product.introPrice.price === 0 ? `${p.product.introPrice.periodNumberOfUnits} ${String(p.product.introPrice.periodUnit).toLowerCase()}${p.product.introPrice.periodNumberOfUnits === 1 ? '' : 's'} free` : null,
      pkg: p,
    }));
  } catch { return null; }
}

/** Opens the store's own confirmation sheet. Nothing is charged until the person confirms there. */
export async function buy(o: Offer): Promise<PurchaseResult> {
  const P = await sdk();
  if (!P) return 'failed';
  try {
    await P.purchasePackage(o.pkg as never);
    return 'bought';
  } catch (e) {
    const err = e as { userCancelled?: boolean; code?: string | number };
    if (err.userCancelled) return 'cancelled';
    if (String(err.code) === '8' || err.code === 'PAYMENT_PENDING_ERROR') return 'pending';
    return 'failed';
  }
}

export async function restore(): Promise<'restored' | 'nothing' | 'failed'> {
  const P = await sdk();
  if (!P) return 'failed';
  try { const info = await P.restorePurchases(); return info.entitlements.active.plus ? 'restored' : 'nothing'; } catch { return 'failed'; }
}

/** The store's own page for changing or cancelling a subscription. */
export const manageUrl = (): string => (Platform.OS === 'ios' ? 'https://apps.apple.com/account/subscriptions' : 'https://play.google.com/store/account/subscriptions');
