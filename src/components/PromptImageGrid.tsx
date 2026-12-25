import React, { useEffect, useRef, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { PromptItem } from '../types/prompt';
import {
  isUnityAdsPlacementActive,
  updateInlineBannerPosition,
  hideInlineBannerAd,
} from '../services/unityAds';

const INLINE_BANNER_INTERVAL = 6; // After every 3 rows (2 cards per row on mobile)

interface PromptImageTileProps {
  prompt: PromptItem;
  onOpenPrompt: (prompt: PromptItem) => void;
}

const PromptImageTile: React.FC<PromptImageTileProps> = ({
  prompt,
  onOpenPrompt,
}) => {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  return (
    <button
      type="button"
      onClick={() => onOpenPrompt(prompt)}
      aria-label={prompt.title}
      className="group relative block w-full overflow-hidden rounded-2xl bg-slate-100 dark:bg-slate-800/80 shadow-sm hover:shadow-md dark:shadow-black/30 transition-all duration-200 active:scale-[0.985] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
    >
      {failed ? (
        <div className="w-full aspect-[3/4] flex flex-col items-center justify-center p-4 text-center bg-gradient-to-br from-slate-100 to-slate-200/70 dark:from-slate-800 dark:to-slate-900">
          <ImageOff className="w-6 h-6 text-slate-400 dark:text-slate-500 mb-2" />
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 line-clamp-2">
            {prompt.title}
          </span>
        </div>
      ) : (
        <div className="relative w-full">
          {!loaded && (
            <div
              aria-hidden="true"
              className="w-full aspect-[3/4] bg-slate-200/70 dark:bg-slate-800 animate-pulse"
            />
          )}
          <img
            src={prompt.imageUrl}
            alt={prompt.title}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={() => setLoaded(true)}
            onError={() => {
              setFailed(true);
              setLoaded(true);
            }}
            className={`w-full h-auto block object-contain transition-transform duration-300 group-hover:scale-[1.02] ${
              loaded ? 'opacity-100 relative' : 'opacity-0 absolute inset-0'
            }`}
          />
        </div>
      )}
    </button>
  );
};

interface PromptImageGridProps {
  prompts: PromptItem[];
  onOpenPrompt: (prompt: PromptItem) => void;
}

export const PromptImageGrid: React.FC<PromptImageGridProps> = ({
  prompts,
  onOpenPrompt,
}) => {
  const bannerActive = isUnityAdsPlacementActive('homeBanner');
  const gridRef = useRef<HTMLDivElement | null>(null);

  // Sync the single native Unity Ads BannerView cleanly over the most visible inline slot
  useEffect(() => {
    if (!bannerActive) return;

    let rafId = 0;
    let lastKey = '';

    const syncBannerSlot = () => {
      rafId = 0;
      const container = gridRef.current;
      if (!container) return;

      const slots = container.querySelectorAll<HTMLElement>(
        '[data-unity-inline-banner="true"]'
      );
      if (slots.length === 0) {
        if (lastKey !== 'hidden') {
          lastKey = 'hidden';
          updateInlineBannerPosition(0, false).catch(() => {});
        }
        return;
      }

      const headerEl = document.querySelector('header');
      const headerBottom = headerEl ? headerEl.getBoundingClientRect().bottom : 84;
      const navTop = window.innerHeight - 62;

      let bestTop: number | null = null;
      let bestDistance = Infinity;
      const targetCenter = headerBottom + (navTop - headerBottom) * 0.5;

      slots.forEach((slot) => {
        const inner =
          slot.querySelector<HTMLElement>('[data-unity-banner-target="true"]') || slot;
        const rect = inner.getBoundingClientRect();
        // Only show banner when it fits cleanly inside the viewport between header & bottom nav
        if (rect.top >= headerBottom + 6 && rect.bottom <= navTop - 6) {
          const dist = Math.abs(rect.top + rect.height / 2 - targetCenter);
          if (dist < bestDistance) {
            bestDistance = dist;
            bestTop = rect.top;
          }
        }
      });

      if (bestTop !== null) {
        const rounded = Math.round(bestTop);
        const key = `v:${rounded}`;
        if (key !== lastKey) {
          lastKey = key;
          updateInlineBannerPosition(rounded, true).catch(() => {});
        }
      } else if (lastKey !== 'hidden') {
        lastKey = 'hidden';
        updateInlineBannerPosition(0, false).catch(() => {});
      }
    };

    const scheduleSync = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(syncBannerSlot);
      }
    };

    scheduleSync();
    window.addEventListener('scroll', scheduleSync, { passive: true });
    window.addEventListener('resize', scheduleSync, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', scheduleSync);
      window.removeEventListener('resize', scheduleSync);
      hideInlineBannerAd().catch(() => {});
    };
  }, [bannerActive, prompts.length]);

  const items: React.ReactNode[] = [];
  prompts.forEach((prompt, index) => {
    items.push(
      <PromptImageTile
        key={prompt.id}
        prompt={prompt}
        onOpenPrompt={onOpenPrompt}
      />
    );

    const isBannerBoundary =
      bannerActive &&
      (index + 1) % INLINE_BANNER_INTERVAL === 0 &&
      index + 1 < prompts.length;

    if (isBannerBoundary) {
      items.push(
        <div
          key={`inline-banner-${index}`}
          data-unity-inline-banner="true"
          className="col-span-full my-1 rounded-2xl bg-white dark:bg-[#12161f] border border-slate-200/70 dark:border-slate-800/80 shadow-sm dark:shadow-black/30 px-3 py-2 flex flex-col items-center justify-center"
        >
          <span className="self-start text-[10px] font-medium tracking-wide text-slate-400 dark:text-slate-500 mb-1.5">
            Sponsored
          </span>
          <div
            data-unity-banner-target="true"
            className="w-[320px] max-w-full h-[50px] flex items-center justify-center"
          />
        </div>
      );
    }
  });

  return (
    <div
      ref={gridRef}
      className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4 items-start"
    >
      {items}
    </div>
  );
};
