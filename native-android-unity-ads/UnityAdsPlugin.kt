package app.piktrio.prompts

import android.util.TypedValue
import android.view.Gravity
import android.view.ViewGroup
import android.widget.FrameLayout
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.unity3d.ads.IUnityAdsInitializationListener
import com.unity3d.ads.IUnityAdsLoadListener
import com.unity3d.ads.IUnityAdsShowListener
import com.unity3d.ads.UnityAds
import com.unity3d.ads.UnityAdsLoadOptions
import com.unity3d.ads.UnityAdsShowOptions
import com.unity3d.services.banners.BannerErrorInfo
import com.unity3d.services.banners.BannerView
import com.unity3d.services.banners.UnityBannerSize

/**
 * Native Capacitor Android bridge for LIVE Unity Ads (Piktrio).
 *
 * Configured credentials:
 * - Game ID: 800557383
 * - Banner Placement: BP_Banner_Android
 * - Interstitial Placement: BP_Interstitial_Android
 * - Rewarded Placement: BP_Rewarded_Android
 * - testMode: false (LIVE production ads)
 */
@CapacitorPlugin(name = "UnityAdsPlugin")
class UnityAdsPlugin : Plugin() {

    private val defaultGameId = "800557383"
    private val defaultBannerId = "BP_Banner_Android"
    private val defaultInterstitialId = "BP_Interstitial_Android"
    private val defaultRewardedId = "BP_Rewarded_Android"

    private var bannerView: BannerView? = null
    private var activeBannerId: String? = null

    @PluginMethod
    fun initialize(call: PluginCall) {
        val gameId = call.getString("gameId") ?: defaultGameId
        val testMode = call.getBoolean("testMode", false)

        if (UnityAds.isInitialized) {
            preloadDefaultPlacements()
            call.resolve()
            return
        }

        activity.runOnUiThread {
            UnityAds.initialize(
                context,
                gameId,
                testMode,
                object : IUnityAdsInitializationListener {
                    override fun onInitializationComplete() {
                        preloadDefaultPlacements()
                        call.resolve()
                    }

                    override fun onInitializationFailed(
                        error: UnityAds.UnityAdsInitializationError,
                        message: String
                    ) {
                        call.reject("Unity Ads init failed: $error - $message")
                    }
                }
            )
        }
    }

    private fun preloadDefaultPlacements() {
        preloadSingleAd(defaultInterstitialId)
        preloadSingleAd(defaultRewardedId)
    }

    private fun preloadSingleAd(placementId: String) {
        UnityAds.load(placementId, UnityAdsLoadOptions(), object : IUnityAdsLoadListener {
            override fun onUnityAdsAdLoaded(id: String) {}
            override fun onUnityAdsFailedToLoad(
                id: String,
                error: UnityAds.UnityAdsLoadError,
                message: String
            ) {}
        })
    }

    @PluginMethod
    fun showBanner(call: PluginCall) {
        val adUnitId = call.getString("adUnitId") ?: defaultBannerId
        val width = call.getInt("width", 320) ?: 320
        val height = call.getInt("height", 50) ?: 50
        val bottomOffsetDp = call.getInt("bottomOffsetDp", 58) ?: 58

        activity.runOnUiThread {
            try {
                // Keep existing loaded banner mounted to prevent flickering
                if (bannerView != null && activeBannerId == adUnitId) {
                    bannerView?.visibility = android.view.View.VISIBLE
                    call.resolve()
                    return@runOnUiThread
                }

                destroyBannerInternal()

                val view = BannerView(activity, adUnitId, UnityBannerSize(width, height))
                view.listener = object : BannerView.IListener {
                    override fun onBannerLoaded(bannerAdView: BannerView) {
                        val root = bridge.webView.parent as? ViewGroup ?: return
                        if (bannerAdView.parent == null) {
                            val bottomMarginPx = TypedValue.applyDimension(
                                TypedValue.COMPLEX_UNIT_DIP,
                                bottomOffsetDp.toFloat(),
                                context.resources.displayMetrics
                            ).toInt()

                            val params = FrameLayout.LayoutParams(
                                ViewGroup.LayoutParams.WRAP_CONTENT,
                                ViewGroup.LayoutParams.WRAP_CONTENT
                            ).apply {
                                gravity = Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
                                bottomMargin = bottomMarginPx
                            }
                            root.addView(bannerAdView, params)
                        }
                    }

                    override fun onBannerShown(bannerAdView: BannerView) {}
                    override fun onBannerClick(bannerAdView: BannerView) {}
                    override fun onBannerLeftApplication(bannerAdView: BannerView) {}
                    override fun onBannerFailedToLoad(
                        bannerAdView: BannerView,
                        errorInfo: BannerErrorInfo
                    ) {}
                }

                bannerView = view
                activeBannerId = adUnitId
                view.load()
                call.resolve()
            } catch (e: Exception) {
                call.reject("Failed to show banner: ${e.message}")
            }
        }
    }

    @PluginMethod
    fun hideBanner(call: PluginCall) {
        activity.runOnUiThread {
            destroyBannerInternal()
            call.resolve()
        }
    }

    @PluginMethod
    fun loadAd(call: PluginCall) {
        val adUnitId = call.getString("adUnitId")
        if (adUnitId.isNullOrBlank()) {
            call.reject("Missing adUnitId")
            return
        }

        UnityAds.load(adUnitId, UnityAdsLoadOptions(), object : IUnityAdsLoadListener {
            override fun onUnityAdsAdLoaded(placementId: String) {
                val ret = JSObject()
                ret.put("placementId", placementId)
                call.resolve(ret)
            }

            override fun onUnityAdsFailedToLoad(
                placementId: String,
                error: UnityAds.UnityAdsLoadError,
                message: String
            ) {
                call.reject("Failed to load $placementId: $error - $message")
            }
        })
    }

    @PluginMethod
    fun showAd(call: PluginCall) {
        val adUnitId = call.getString("adUnitId")
        if (adUnitId.isNullOrBlank()) {
            call.reject("Missing adUnitId")
            return
        }

        activity.runOnUiThread {
            UnityAds.show(
                activity,
                adUnitId,
                UnityAdsShowOptions(),
                object : IUnityAdsShowListener {
                    override fun onUnityAdsShowStart(placementId: String) {}
                    override fun onUnityAdsShowClick(placementId: String) {}

                    override fun onUnityAdsShowComplete(
                        placementId: String,
                        state: UnityAds.UnityAdsShowCompletionState
                    ) {
                        preloadSingleAd(placementId)
                        val ret = JSObject()
                        ret.put("placementId", placementId)
                        ret.put("state", state.name)
                        call.resolve(ret)
                    }

                    override fun onUnityAdsShowFailure(
                        placementId: String,
                        error: UnityAds.UnityAdsShowError,
                        message: String
                    ) {
                        preloadSingleAd(placementId)
                        call.reject("Failed to show $placementId: $error - $message")
                    }
                }
            )
        }
    }

    override fun handleOnDestroy() {
        destroyBannerInternal()
        super.handleOnDestroy()
    }

    private fun destroyBannerInternal() {
        bannerView?.let { banner ->
            (banner.parent as? ViewGroup)?.removeView(banner)
            banner.destroy()
            bannerView = null
            activeBannerId = null
        }
    }
}
