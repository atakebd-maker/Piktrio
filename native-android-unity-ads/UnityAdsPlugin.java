package app.piktrio.prompts;

import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import com.unity3d.ads.IUnityAdsInitializationListener;
import com.unity3d.ads.IUnityAdsLoadListener;
import com.unity3d.ads.IUnityAdsShowListener;
import com.unity3d.ads.UnityAds;
import com.unity3d.ads.UnityAdsLoadOptions;
import com.unity3d.ads.UnityAdsShowOptions;
import com.unity3d.services.banners.BannerErrorInfo;
import com.unity3d.services.banners.BannerView;
import com.unity3d.services.banners.UnityBannerSize;

/**
 * Pure Java Capacitor Android plugin bridging LIVE Unity Ads SDK (Piktrio).
 * Pure Java compiles cleanly out-of-the-box in Capacitor's default Android template.
 *
 * Configured credentials:
 * - Game ID: 800557383
 * - Banner Placement: BP_Banner_Android
 * - Interstitial Placement: BP_Interstitial_Android
 * - Rewarded Placement: BP_Rewarded_Android
 * - testMode: false (LIVE production ads)
 */
@CapacitorPlugin(name = "UnityAdsPlugin")
public class UnityAdsPlugin extends Plugin {

    private static final String DEFAULT_GAME_ID = "800557383";
    private static final String DEFAULT_BANNER_ID = "BP_Banner_Android";
    private static final String DEFAULT_INTERSTITIAL_ID = "BP_Interstitial_Android";
    private static final String DEFAULT_REWARDED_ID = "BP_Rewarded_Android";

    private BannerView bannerView = null;
    private String activeBannerId = null;

    @PluginMethod
    public void initialize(final PluginCall call) {
        final String gameId = call.getString("gameId", DEFAULT_GAME_ID);
        final boolean testMode = Boolean.TRUE.equals(call.getBoolean("testMode", false));

        if (UnityAds.isInitialized()) {
            preloadDefaultPlacements();
            call.resolve();
            return;
        }

        getActivity().runOnUiThread(() -> UnityAds.initialize(
            getContext(),
            gameId,
            testMode,
            new IUnityAdsInitializationListener() {
                @Override
                public void onInitializationComplete() {
                    preloadDefaultPlacements();
                    call.resolve();
                }

                @Override
                public void onInitializationFailed(
                    UnityAds.UnityAdsInitializationError error,
                    String message
                ) {
                    call.reject("Unity Ads init failed: " + error + " - " + message);
                }
            }
        ));
    }

    private void preloadDefaultPlacements() {
        preloadSingleAd(DEFAULT_INTERSTITIAL_ID);
        preloadSingleAd(DEFAULT_REWARDED_ID);
    }

    private void preloadSingleAd(final String placementId) {
        UnityAds.load(placementId, new UnityAdsLoadOptions(), new IUnityAdsLoadListener() {
            @Override
            public void onUnityAdsAdLoaded(String id) {}

            @Override
            public void onUnityAdsFailedToLoad(
                String id,
                UnityAds.UnityAdsLoadError error,
                String message
            ) {}
        });
    }

    @PluginMethod
    public void showBanner(final PluginCall call) {
        final String adUnitId = call.getString("adUnitId", DEFAULT_BANNER_ID);
        final int width = call.getInt("width", 320);
        final int height = call.getInt("height", 50);
        final int bottomOffsetDp = call.getInt("bottomOffsetDp", 58);

        getActivity().runOnUiThread(() -> {
            try {
                if (bannerView != null && adUnitId.equals(activeBannerId)) {
                    bannerView.setVisibility(View.VISIBLE);
                    call.resolve();
                    return;
                }

                destroyBannerInternal();

                final BannerView view = new BannerView(
                    getActivity(),
                    adUnitId,
                    new UnityBannerSize(width, height)
                );

                view.setListener(new BannerView.IListener() {
                    @Override
                    public void onBannerLoaded(BannerView bannerAdView) {
                        ViewGroup root = (ViewGroup) getBridge().getWebView().getParent();
                        if (root != null && bannerAdView.getParent() == null) {
                            int bottomMarginPx = (int) TypedValue.applyDimension(
                                TypedValue.COMPLEX_UNIT_DIP,
                                bottomOffsetDp,
                                getContext().getResources().getDisplayMetrics()
                            );
                            FrameLayout.LayoutParams params = new FrameLayout.LayoutParams(
                                ViewGroup.LayoutParams.WRAP_CONTENT,
                                ViewGroup.LayoutParams.WRAP_CONTENT
                            );
                            params.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
                            params.bottomMargin = bottomMarginPx;
                            root.addView(bannerAdView, params);
                        }
                    }

                    @Override
                    public void onBannerShown(BannerView bannerAdView) {}

                    @Override
                    public void onBannerClick(BannerView bannerAdView) {}

                    @Override
                    public void onBannerLeftApplication(BannerView bannerAdView) {}

                    @Override
                    public void onBannerFailedToLoad(
                        BannerView bannerAdView,
                        BannerErrorInfo errorInfo
                    ) {}
                });

                bannerView = view;
                activeBannerId = adUnitId;
                view.load();
                call.resolve();
            } catch (Exception e) {
                call.reject("Failed to show banner: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void hideBanner(final PluginCall call) {
        getActivity().runOnUiThread(() -> {
            destroyBannerInternal();
            call.resolve();
        });
    }

    @PluginMethod
    public void loadAd(final PluginCall call) {
        final String adUnitId = call.getString("adUnitId");
        if (adUnitId == null || adUnitId.trim().isEmpty()) {
            call.reject("Missing adUnitId");
            return;
        }

        UnityAds.load(adUnitId, new UnityAdsLoadOptions(), new IUnityAdsLoadListener() {
            @Override
            public void onUnityAdsAdLoaded(String placementId) {
                JSObject ret = new JSObject();
                ret.put("placementId", placementId);
                call.resolve(ret);
            }

            @Override
            public void onUnityAdsFailedToLoad(
                String placementId,
                UnityAds.UnityAdsLoadError error,
                String message
            ) {
                call.reject("Failed to load " + placementId + ": " + error + " - " + message);
            }
        });
    }

    @PluginMethod
    public void showAd(final PluginCall call) {
        final String adUnitId = call.getString("adUnitId");
        if (adUnitId == null || adUnitId.trim().isEmpty()) {
            call.reject("Missing adUnitId");
            return;
        }

        getActivity().runOnUiThread(() -> UnityAds.show(
            getActivity(),
            adUnitId,
            new UnityAdsShowOptions(),
            new IUnityAdsShowListener() {
                @Override
                public void onUnityAdsShowStart(String placementId) {}

                @Override
                public void onUnityAdsShowClick(String placementId) {}

                @Override
                public void onUnityAdsShowComplete(
                    String placementId,
                    UnityAds.UnityAdsShowCompletionState state
                ) {
                    preloadSingleAd(placementId);
                    JSObject ret = new JSObject();
                    ret.put("placementId", placementId);
                    ret.put("state", state.name());
                    call.resolve(ret);
                }

                @Override
                public void onUnityAdsShowFailure(
                    String placementId,
                    UnityAds.UnityAdsShowError error,
                    String message
                ) {
                    preloadSingleAd(placementId);
                    call.reject("Failed to show " + placementId + ": " + error + " - " + message);
                }
            }
        ));
    }

    @Override
    protected void handleOnDestroy() {
        destroyBannerInternal();
        super.handleOnDestroy();
    }

    private void destroyBannerInternal() {
        if (bannerView != null) {
            ViewGroup parent = (ViewGroup) bannerView.getParent();
            if (parent != null) {
                parent.removeView(bannerView);
            }
            bannerView.destroy();
            bannerView = null;
            activeBannerId = null;
        }
    }
}
