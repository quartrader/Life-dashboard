/**
 * One-time "Pro" upgrade via Google Play Billing / App Store (expo-iap).
 *
 * The product is a non-consumable in-app product with id PRO_SKU. Create it in
 * Play Console (Monetize → Products → In-app products) and App Store Connect.
 * Entitlement is cached locally in settings.isPro and re-validated with
 * "Restore purchase", which queries the store for owned products.
 *
 * expo-iap is a native module: it works in a development/production build but
 * not in Expo Go. Every call below degrades to a clear error in that case.
 */
import { Platform } from 'react-native';
import { saveSettings } from '@/db/settings';

export const PRO_SKU = 'life_dashboard_pro';

export const FREE_LIMITS = {
  habits: 3,
  goals: 3,
};

export const PRO_FEATURES: { icon: string; title: string; body: string }[] = [
  { icon: 'infinite', title: 'Unlimited habits & goals', body: `Free includes ${FREE_LIMITS.habits} habits and ${FREE_LIMITS.goals} active goals.` },
  { icon: 'grid', title: 'Advanced dashboard', body: 'Reorder sections and add Week, Focus, Streaks and Pinned notes widgets.' },
  { icon: 'stats-chart', title: 'Advanced analytics', body: '30-day and 90-day trends, per-habit consistency and life-area breakdown.' },
  { icon: 'color-palette', title: 'Additional themes', body: 'Ocean, Desert Sand, Lavender, Rosewood and Graphite.' },
  { icon: 'cloud-download', title: 'Export & backup', body: 'Full backup files you can store anywhere, plus CSV export of tasks.' },
];

type IapModule = typeof import('expo-iap');
let iap: IapModule | null | undefined;

function loadIap(): IapModule | null {
  if (iap !== undefined) return iap;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    iap = require('expo-iap') as IapModule;
  } catch {
    iap = null;
  }
  return iap;
}

export class StoreUnavailableError extends Error {
  constructor() {
    super('In-app purchases are not available in this build. Install the app from Google Play to upgrade.');
  }
}

let connected = false;
async function connect(): Promise<IapModule> {
  const m = loadIap();
  if (!m || Platform.OS === 'web') throw new StoreUnavailableError();
  if (!connected) {
    try {
      await m.initConnection();
      connected = true;
    } catch {
      throw new StoreUnavailableError();
    }
  }
  return m;
}

export async function getProPrice(): Promise<string | null> {
  try {
    const m = await connect();
    const products = (await m.fetchProducts({ skus: [PRO_SKU], type: 'in-app' })) as any[] | null;
    const p = products?.find((x) => x.id === PRO_SKU || x.productId === PRO_SKU);
    return p?.displayPrice ?? p?.localizedPrice ?? null;
  } catch {
    return null;
  }
}

async function grant() {
  await saveSettings({ isPro: true });
}

/**
 * Start the purchase. Resolves true once the purchase is confirmed and
 * acknowledged, false if the user cancelled.
 */
export async function purchasePro(): Promise<boolean> {
  const m = await connect();
  return new Promise<boolean>((resolve, reject) => {
    const cleanup = () => {
      okSub.remove();
      errSub.remove();
    };
    const okSub = m.purchaseUpdatedListener(async (purchase: any) => {
      if (purchase.productId !== PRO_SKU) return;
      if (purchase.purchaseState === 'pending') return; // e.g. cash payment pending; restore later
      try {
        await m.finishTransaction({ purchase, isConsumable: false });
      } catch {}
      await grant();
      cleanup();
      resolve(true);
    });
    const errSub = m.purchaseErrorListener((error: any) => {
      cleanup();
      const code = String(error?.code ?? '').toLowerCase();
      if (code.includes('cancel')) resolve(false);
      else if (code.includes('already-owned') || code.includes('alreadyowned')) restorePro().then(resolve, reject);
      else reject(new Error(error?.message || 'Purchase failed'));
    });
    m.requestPurchase({
      request: { apple: { sku: PRO_SKU }, google: { skus: [PRO_SKU] } },
      type: 'in-app',
    } as any).catch((e: any) => {
      cleanup();
      reject(e);
    });
  });
}

/** Query the store for an owned Pro purchase. Returns whether Pro is active. */
export async function restorePro(): Promise<boolean> {
  const m = await connect();
  const purchases = ((await m.getAvailablePurchases()) as any[]) ?? [];
  const owned = purchases.find((p) => p.productId === PRO_SKU && p.purchaseState !== 'pending');
  if (owned) {
    try {
      await m.finishTransaction({ purchase: owned, isConsumable: false });
    } catch {}
    await grant();
    return true;
  }
  return false;
}
