/**
 * Unity Ads Integration Layer (Native Android Capacitor Bridge — LIVE MODE)
 *
 * Configured with Piktrio's live Unity Ads Android credentials:
 * - Game ID: 800557383
 * - Organization Core ID: 18968578355669 (dashboard reference only)
 * - Banner Placement: BP_Banner_Android (inline between gallery rows on Android APK)
 * - Interstitial Placement: BP_Interstitial_Android (on app open + on Copy Prompt click)
 * - Rewarded Placement: BP_Rewarded_Android (kept configured, no button below Copy Prompt)
 * - Test Mode: false (LIVE production ads)
 *
 * NOTE:
 * - On normal web browsers, `isNativeAndroidBridgeAvailable()` is false so zero ads render.
 * - On Android APK, Unity Ads runs live with ZERO test mode.
 * - Ensure Unity Dashboard → Monetization → Settings → Test Mode is OFF.
 */

export type UnityAdPlacementKey = 'homeBanner' | 'interstitial' | 'rewarded';

export interface UnityAdsPlacementConfig {
  id: string;
  enabled: boolean;
}

export interface UnityAdsConfig {
  enabled: boolean;
  gameId: string;
  organizationCoreId: string;
  testMode: boolean;
  placements: Record<UnityAdPlacementKey, UnityAdsPlacementConfig>;
}

export interface UnityAdsAdapter {
  initialize(config: UnityAdsConfig): Promise<void>;
  showBanner(placementId: string, topDp?: number): Promise<void>;
  updateBannerPosition(placementId: string, topDp: number, visible: boolean): Promise<void>;
  hideBanner(placementId: string): Promise<void>;
  preloadInterstitial(placementId: string): Promise<void>;
  showInterstitial(placementId: string): Promise<boolean>;
}

interface NativeUnityAdsPlugin {
  initialize(options: { gameId: string; testMode: boolean }): Promise<void>;
  showBanner(options: {
    adUnitId: string;
    width?: number;
    height?: number;
    topDp?: number;
  }): Promise<void>;
  updateBannerPosition?(options: {
    adUnitId: string;
    topDp: number;
    visible: boolean;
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
      enabled: false,
    },
  },
};

let customAdapter: UnityAdsAdapter | null = null;
let initPromise: Promise<void> | null = null;
let appOpenAdAttempted = false;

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
  async updateBannerPosition() {},
  async hideBanner() {},
  async preloadInterstitial() {},
  async showInterstitial() {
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
    async showBanner(placementId, topDp = 0) {
      await plugin.showBanner({
        adUnitId: placementId,
        width: 320,
        height: 50,
        topDp,
      });
    },
    async updateBannerPosition(placementId, topDp, visible) {
      if (typeof plugin.updateBannerPosition === 'function') {
        await plugin.updateBannerPosition({
          adUnitId: placementId,
          topDp,
          visible,
        });
      } else if (visible) {
        await plugin.showBanner({
          adUnitId: placementId,
          width: 320,
          height: 50,
          topDp,
        });
      } else {
        await plugin.hideBanner();
      }
    },
    async hideBanner() {
      await plugin.hideBanner();
    },
    async preloadInterstitial(placementId) {
      await plugin.loadAd({ adUnitId: placementId }).catch(() => {});
    },
    async showInterstitial(placementId) {
      try {
        const result = await plugin.showAd({ adUnitId: placementId });
        plugin.loadAd({ adUnitId: placementId }).catch(() => {});
        return result.state === 'COMPLETED' || result.state === 'SKIPPED';
      } catch {
        // Attempt fresh load & show once if not preloaded yet
        try {
          await plugin.loadAd({ adUnitId: placementId });
          const retry = await plugin.showAd({ adUnitId: placementId });
          plugin.loadAd({ adUnitId: placementId }).catch(() => {});
          return retry.state === 'COMPLETED' || retry.state === 'SKIPPED';
        } catch {
          return false;
        }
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

/**
 * Initializes Unity Ads inside the Android APK and displays one live full-screen
 * interstitial ad when the app opens, then preloads the next one for Copy Prompt.
 */
export async function initUnityAdsAndShowAppOpen(): Promise<void> {
  if (!UNITY_ADS_CONFIG.enabled || !UNITY_ADS_CONFIG.gameId.trim()) return;
  const hasBridge = Boolean(customAdapter) || isNativeAndroidBridgeAvailable();
  if (!hasBridge) return;

  if (!initPromise) {
    initPromise = (async () => {
      const adapter = getActiveAdapter();
      await adapter.initialize(UNITY_ADS_CONFIG);

      if (UNITY_ADS_CONFIG.placements.interstitial.enabled) {
        await adapter.preloadInterstitial(
          UNITY_ADS_CONFIG.placements.interstitial.id
        );
        if (!appOpenAdAttempted) {
          appOpenAdAttempted = true;
          // Show app-open interstitial once on launch, then preload next for Copy Prompt
          await adapter
            .showInterstitial(UNITY_ADS_CONFIG.placements.interstitial.id)
            .catch(() => {});
        }
      }
    })().catch(() => {
      initPromise = null;
    });
  }
  await initPromise;
}

export async function updateInlineBannerPosition(
  topDp: number,
  visible: boolean
): Promise<void> {
  if (!isUnityAdsPlacementActive('homeBanner')) return;
  if (!initPromise) return;
  await initPromise;
  await getActiveAdapter().updateBannerPosition(
    UNITY_ADS_CONFIG.placements.homeBanner.id,
    Math.max(0, Math.round(topDp)),
    visible
  );
}

export async function hideInlineBannerAd(): Promise<void> {
  if (!isUnityAdsPlacementActive('homeBanner')) return;
  await getActiveAdapter().hideBanner(UNITY_ADS_CONFIG.placements.homeBanner.id);
}

/**
 * Displays the live full-screen Unity Interstitial Ad when the user taps Copy Prompt
 * (inside the Android APK only; instant copy is never delayed by a countdown timer).
 */
export async function showFullScreenAdOnCopy(): Promise<boolean> {
  if (!isUnityAdsPlacementActive('interstitial')) return false;
  if (!initPromise) {
    await initUnityAdsAndShowAppOpen();
  } else {
    await initPromise;
  }
  return getActiveAdapter().showInterstitial(
    UNITY_ADS_CONFIG.placements.interstitial.id
  );
}
