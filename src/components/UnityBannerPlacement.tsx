import React, { useEffect } from 'react';
import {
  isUnityAdsPlacementActive,
  showHomeBannerAd,
  hideHomeBannerAd,
  UnityAdPlacementKey,
} from '../services/unityAds';

interface UnityBannerPlacementProps {
  placement?: UnityAdPlacementKey;
  /** Keep mounted persistently above the bottom navigation bar in Android APKs. */
  docked?: boolean;
  bottomOffsetDp?: number;
  className?: string;
}

/**
 * Native Unity Ads banner placement slot.
 * Renders nothing on web browsers (zero fake banners or blank boxes).
 * Inside the Android APK, docks the live BP_Banner_Android banner cleanly above
 * the fixed bottom navigation bar and reserves clearance space.
 */
export const UnityBannerPlacement: React.FC<UnityBannerPlacementProps> = ({
  placement = 'homeBanner',
  docked = false,
  bottomOffsetDp = 58,
  className = '',
}) => {
  const active = isUnityAdsPlacementActive(placement);

  useEffect(() => {
    if (!active || placement !== 'homeBanner') return;
    showHomeBannerAd(bottomOffsetDp).catch(() => {});
    return () => {
      if (!docked) {
        hideHomeBannerAd().catch(() => {});
      }
    };
  }, [active, placement, bottomOffsetDp, docked]);

  if (!active) return null;

  return (
    <div
      data-unity-placement={placement}
      aria-label="Advertisement slot"
      className={docked ? `h-[56px] w-full shrink-0 ${className}` : className}
    />
  );
};
