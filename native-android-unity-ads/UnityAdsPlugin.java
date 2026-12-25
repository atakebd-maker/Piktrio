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
 *
 * Configured credentials:
 * - Game ID: 800557383
 * - Banner Placement: BP_Banner_Android (inline mid-feed positioned)
 * - Interstitial Placement: BP_Interstitial_Android (on app open + on Copy Prompt)
 * - testMode: false (LIVE production ads)
 */
@CapacitorPlugin(name = "UnityAdsPlugin")
public class UnityAdsPlugin extends Plugin {

    private static final String DEFAULT_GAME_ID = "800557383";
    private static final String DEFAULT_BANNER_ID = "BP_Banner_Android";
    private static final String DEFAULT_INTERSTITIAL_ID = "BP_Interstitial_Android";

    private BannerView bannerView = null;
    private String activeBannerId = null;
    private int pendingTopPx = 0;
    private boolean pendingVisible = false;

    @PluginMethod
    public void initialize(final PluginCall call) {
        final String gameId = call.getString("gameId", DEFAULT_GAME_ID);
        final boolean testMode = Boolean.TRUE.equals(call.getBoolean("testMode", false));

        if (UnityAds.isInitialized()) {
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

    private int dpToPx(int dp) {
        return (int) TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            dp,
            getContext().getResources().getDisplayMetrics()
        );
    }

    private void ensureBannerCreated(final String adUnitId, final int width, final int height) {
        if (bannerView != null && adUnitId.equals(activeBannerId)) {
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
                getActivity().runOnUiThread(() -> {
                    ViewGroup root = (ViewGroup) getBridge().getWebView().getParent();
                    if (root != null && bannerAdView.getParent() == null) {
                        FrameLayout.LayoutParams params = new FrameLayout.LayoutParams(
                            ViewGroup.LayoutParams.WRAP_CONTENT,
                            ViewGroup.LayoutParams.WRAP_CONTENT
                        );
                        params.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
                        params.topMargin = pendingTopPx;
                        bannerAdView.setVisibility(pendingVisible ? View.VISIBLE : View.INVISIBLE);
                        root.addView(bannerAdView, params);
                    } else if (bannerAdView.getLayoutParams() instanceof FrameLayout.LayoutParams) {
                        FrameLayout.LayoutParams params = (FrameLayout.LayoutParams) bannerAdView.getLayoutParams();
                        params.topMargin = pendingTopPx;
                        bannerAdView.setLayoutParams(params);
                        bannerAdView.setVisibility(pendingVisible ? View.VISIBLE : View.INVISIBLE);
                    }
                });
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
    }

    @PluginMethod
    public void showBanner(final PluginCall call) {
        final String adUnitId = call.getString("adUnitId", DEFAULT_BANNER_ID);
        final int width = call.getInt("width", 320);
        final int height = call.getInt("height", 50);
        final int topDp = call.getInt("topDp", 0);

        getActivity().runOnUiThread(() -> {
            try {
                pendingTopPx = dpToPx(topDp);
                pendingVisible = true;
                ensureBannerCreated(adUnitId, width, height);
                applyBannerLayout();
                call.resolve();
            } catch (Exception e) {
                call.reject("Failed to show banner: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void updateBannerPosition(final PluginCall call) {
        final String adUnitId = call.getString("adUnitId", DEFAULT_BANNER_ID);
        final int topDp = call.getInt("topDp", 0);
        final boolean visible = Boolean.TRUE.equals(call.getBoolean("visible", false));

        getActivity().runOnUiThread(() -> {
            try {
                pendingTopPx = dpToPx(topDp);
                pendingVisible = visible;
                if (visible && (bannerView == null || !adUnitId.equals(activeBannerId))) {
                    ensureBannerCreated(adUnitId, 320, 50);
                }
                applyBannerLayout();
                call.resolve();
            } catch (Exception e) {
                call.reject("Failed to update banner: " + e.getMessage());
            }
        });
    }

    private void applyBannerLayout() {
        if (bannerView == null) return;
        if (bannerView.getLayoutParams() instanceof FrameLayout.LayoutParams) {
            FrameLayout.LayoutParams params = (FrameLayout.LayoutParams) bannerView.getLayoutParams();
            params.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
            params.topMargin = pendingTopPx;
            bannerView.setLayoutParams(params);
        }
        bannerView.setVisibility(pendingVisible ? View.VISIBLE : View.INVISIBLE);
    }

    @PluginMethod
    public void hideBanner(final PluginCall call) {
        getActivity().runOnUiThread(() -> {
            pendingVisible = false;
            if (bannerView != null) {
                bannerView.setVisibility(View.INVISIBLE);
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void loadAd(final PluginCall call) {
        final String adUnitId = call.getString("adUnitId", DEFAULT_INTERSTITIAL_ID);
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
        final String adUnitId = call.getString("adUnitId", DEFAULT_INTERSTITIAL_ID);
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
