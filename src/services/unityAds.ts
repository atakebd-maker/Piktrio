/**
 * Unity Ads Integration Layer (Native Android Capacitor Bridge — LIVE MODE)
 *
 * Configured with Piktrio's live Unity Ads Android credentials:
 * - Game ID: 800557383
 * - Organization Core ID: 18968578355669 (dashboard reference only)
 * - Banner Placement: BP_Banner_Android
 * - Interstitial Placement: BP_Interstitial_Android
 * - Rewarded Placement: BP_Rewarded_Android
 * - Test Mode: false (LIVE production ads)
 *
 * IMPORTANT:
 * - In normal web browsers, `isNativeAndroidBridgeAvailable()` is false, so
 *   no ad SDK runs, no blank placeholders appear, and the web app stays clean.
 * - Inside the compiled Capacitor Android APK (using `native-android-unity-ads/UnityAdsPlugin.kt`),
 *   all three placements run live with Unity Ads Android SDK.
 * - Make sure Unity Dashboard → Monetization → Settings → Test Mode is OFF
 *   so Unity serves live ads directly.
 */

export type UnityAdPlacementKey = 'homeBanner' | 'interstitial' | 'rewarded';

export interface UnityAdsPlacementConfig {
  id: string;
  enabled: boolean;
}

export interface UnityAdsConfig {
  /** Master switch for native Android Unity Ads. */
  enabled: boolean;
  /** Unity Ads Android Game ID. */
  gameId: string;
  /** Unity Organization Core ID (dashboard reference only). */
  organizationCoreId: string;
  /** false = LIVE production ads (no test ads). */
  testMode: boolean;
  /** Live Unity Ads placement IDs. */
  placements: Record<UnityAdPlacementKey, UnityAdsPlacementConfig>;
}

export interface UnityAdsAdapter {
  initialize(config: UnityAdsConfig): Promise<void>;
  showBanner(placementId: string, bottomOffsetDp?: number): Promise<void>;
  hideBanner(placementId: string): Promise<void>;
  preloadInterstitial(placementId: string): Promise<void>;
  preloadRewarded(placementId: string): Promise<void>;
  showInterstitial(placementId: string): Promise<boolean>;
  showRewarded(placementId: string): Promise<boolean>;
}

interface NativeUnityAdsPlugin {
  initialize(options: { gameId: string; testMode: boolean }): Promise<void>;
  showBanner(options: {
    adUnitId: string;
    width?: number;
    height?: number;
    bottomOffsetDp?: number;
  }): Promise<void>;
  hideBanner(): Promise<void>;
  loadAd(options: { adUnitId: string }): Promise<{ placementId: string }>;
  showAd(options: {
    adUnitId: string;
  }): Promise<{ placementId: string; state: string }>;
}

interface CapacitorWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
    Plugins?: {
      UnityAdsPlugin?: NativeUnityAdsPlugin;
    };
  };
}

export const UNITY_ADS_CONFIG: UnityAdsConfig = {
  enabled: true,
  gameId: '800557383',
  organizationCoreId: '18968578355669',
  testMode: false,
  placements: {
    homeBanner: {
      id: 'BP_Banner_Android',
      enabled: true,
    },
    interstitial: {
      id: 'BP_Interstitial_Android',
      enabled: true,
    },
    rewarded: {
      id: 'BP_Rewarded_Android',
      enabled: true,
    },
  },
};

const INTERSTITIAL_EVERY_N_VIEWS = 3;
const INTERSTITIAL_COOLDOWN_MS = 45_000;
const INTERSTITIAL_STORAGE_KEY = 'piktrio_interstitial_views';

let customAdapter: UnityAdsAdapter | null = null;
let initPromise: Promise<void> | null = null;
let lastInterstitialShownAt = 0;

function getNativePlugin(): NativeUnityAdsPlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as CapacitorWindow).Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  if (cap.getPlatform && cap.getPlatform() !== 'android') return null;
  return cap.Plugins?.UnityAdsPlugin ?? null;
}

export function isNativeAndroidBridgeAvailable(): boolean {
  return Boolean(getNativePlugin());
}

const noopAdapter: UnityAdsAdapter = {
  async initialize() {},
  async showBanner() {},
  async hideBanner() {},
  async preloadInterstitial() {},
  async preloadRewarded() {},
  async showInterstitial() {
    return false;
  },
  async showRewarded() {
    return false;
  },
};

function createCapacitorAdapter(plugin: NativeUnityAdsPlugin): UnityAdsAdapter {
  return {
    async initialize(config) {
      await plugin.initialize({
        gameId: config.gameId,
        testMode: config.testMode,
      });
    },
    async showBanner(placementId, bottomOffsetDp = 58) {
      await plugin.showBanner({
        adUnitId: placementId,
        width: 320,
        height: 50,
        // Docked cleanly above Piktrio's fixed BottomNavBar (56dp)
        bottomOffsetDp,
      });
    },
    async hideBanner() {
      await plugin.hideBanner();
    },
    async preloadInterstitial(placementId) {
      await plugin.loadAd({ adUnitId: placementId }).catch(() => {});
    },
    async preloadRewarded(placementId) {
      await plugin.loadAd({ adUnitId: placementId }).catch(() => {});
    },
    async showInterstitial(placementId) {
      try {
        const result = await plugin.showAd({ adUnitId: placementId });
        plugin.loadAd({ adUnitId: placementId }).catch(() => {});
        return result.state === 'COMPLETED' || result.state === 'SKIPPED';
      } catch {
        // Attempt loading a fresh ad for next time
        plugin.loadAd({ adUnitId: placementId }).catch(() => {});
        return false;
      }
    },
    async showRewarded(placementId) {
      try {
        const result = await plugin.showAd({ adUnitId: placementId });
        plugin.loadAd({ adUnitId: placementId }).catch(() => {});
        return result.state === 'COMPLETED';
      } catch {
        await plugin.loadAd({ adUnitId: placementId });
        const retry = await plugin.showAd({ adUnitId: placementId });
        plugin.loadAd({ adUnitId: placementId }).catch(() => {});
        return retry.state === 'COMPLETED';
      }
    },
  };
}

function getActiveAdapter(): UnityAdsAdapter {
  if (customAdapter) return customAdapter;
  const nativePlugin = getNativePlugin();
  if (nativePlugin) return createCapacitorAdapter(nativePlugin);
  return noopAdapter;
}

export function registerUnityAdsAdapter(adapter: UnityAdsAdapter): void {
  customAdapter = adapter;
}

export function isUnityAdsPlacementActive(key: UnityAdPlacementKey): boolean {
  const hasBridge = Boolean(customAdapter) || isNativeAndroidBridgeAvailable();
  return Boolean(
    hasBridge &&
      UNITY_ADS_CONFIG.enabled &&
      UNITY_ADS_CONFIG.gameId.trim().length > 0 &&
      UNITY_ADS_CONFIG.placements[key]?.enabled &&
      UNITY_ADS_CONFIG.placements[key]?.id.trim().length > 0
  );
}

export async function initUnityAds(): Promise<void> {
  if (!UNITY_ADS_CONFIG.enabled || !UNITY_ADS_CONFIG.gameId.trim()) return;
  const hasBridge = Boolean(customAdapter) || isNativeAndroidBridgeAvailable();
  if (!hasBridge) return;

  if (!initPromise) {
    initPromise = (async () => {
      const adapter = getActiveAdapter();
      await adapter.initialize(UNITY_ADS_CONFIG);
      if (UNITY_ADS_CONFIG.placements.interstitial.enabled) {
        adapter
          .preloadInterstitial(UNITY_ADS_CONFIG.placements.interstitial.id)
          .catch(() => {});
      }
      if (UNITY_ADS_CONFIG.placements.rewarded.enabled) {
        adapter
          .preloadRewarded(UNITY_ADS_CONFIG.placements.rewarded.id)
          .catch(() => {});
      }
    })().catch(() => {
      initPromise = null;
    });
  }
  await initPromise;
}

export async function showHomeBannerAd(bottomOffsetDp = 58): Promise<void> {
  if (!isUnityAdsPlacementActive('homeBanner')) return;
  await initUnityAds();
  await getActiveAdapter().showBanner(
    UNITY_ADS_CONFIG.placements.homeBanner.id,
    bottomOffsetDp
  );
}

export async function hideHomeBannerAd(): Promise<void> {
  if (!isUnityAdsPlacementActive('homeBanner')) return;
  await getActiveAdapter().hideBanner(UNITY_ADS_CONFIG.placements.homeBanner.id);
}

export async function showOptionalInterstitialAd(): Promise<boolean> {
  if (!isUnityAdsPlacementActive('interstitial')) return false;
  await initUnityAds();
  const shown = await getActiveAdapter().showInterstitial(
    UNITY_ADS_CONFIG.placements.interstitial.id
  );
  if (shown) {
    lastInterstitialShownAt = Date.now();
  }
  return shown;
}

/**
 * Shows a live interstitial cleanly every Nth prompt detail exit with a cooldown
 * so ads generate real revenue without interrupting copying or spamming users.
 */
export async function trackAndMaybeShowInterstitial(): Promise<boolean> {
  if (!isUnityAdsPlacementActive('interstitial')) return false;
  const now = Date.now();
  let count = 0;
  try {
    count = Number(window.sessionStorage.getItem(INTERSTITIAL_STORAGE_KEY) || '0') + 1;
    window.sessionStorage.setItem(INTERSTITIAL_STORAGE_KEY, String(count));
  } catch {
    count = INTERSTITIAL_EVERY_N_VIEWS;
  }

  if (count % INTERSTITIAL_EVERY_N_VIEWS !== 0) return false;
  if (now - lastInterstitialShownAt < INTERSTITIAL_COOLDOWN_MS) return false;
  return showOptionalInterstitialAd();
}

export async function showOptionalRewardedAd(): Promise<boolean> {
  if (!isUnityAdsPlacementActive('rewarded')) return false;
  await initUnityAds();
  return getActiveAdapter().showRewarded(UNITY_ADS_CONFIG.placements.rewarded.id);
}
