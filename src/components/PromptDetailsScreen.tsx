import React, { useState, useEffect } from 'react';
import { ArrowLeft, Heart, Copy, Check, ImageOff, PlayCircle } from 'lucide-react';
import { PromptItem } from '../types/prompt';
import { copyToClipboard } from '../utils/clipboard';
import {
  isUnityAdsPlacementActive,
  showOptionalRewardedAd,
} from '../services/unityAds';

interface PromptDetailsScreenProps {
  prompt: PromptItem;
  isFavorite: boolean;
  onToggleFavorite: (promptId: string) => void;
  onBack: () => void;
  onCopied?: () => void;
  onRewardedComplete?: () => void;
}

export const PromptDetailsScreen: React.FC<PromptDetailsScreenProps> = ({
  prompt,
  isFavorite,
  onToggleFavorite,
  onBack,
  onCopied,
  onRewardedComplete,
}) => {
  const [copied, setCopied] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [loadingRewarded, setLoadingRewarded] = useState(false);
  const bannerActive = isUnityAdsPlacementActive('homeBanner');
  const rewardedActive = isUnityAdsPlacementActive('rewarded');

  useEffect(() => {
    setCopied(false);
    setImgFailed(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [prompt.id]);

  const handleCopy = async () => {
    const ok = await copyToClipboard(prompt.prompt);
    if (ok) {
      setCopied(true);
      onCopied?.();
      window.setTimeout(() => setCopied(false), 2400);
    }
  };

  const handleWatchRewarded = async () => {
    if (loadingRewarded) return;
    setLoadingRewarded(true);
    try {
      const completed = await showOptionalRewardedAd();
      if (completed) {
        onRewardedComplete?.();
      }
    } catch {
      // Fail silently without interrupting the user
    } finally {
      setLoadingRewarded(false);
    }
  };

  return (
    <div
      className={`min-h-screen bg-[#fafafa] dark:bg-[#090b10] text-slate-900 dark:text-slate-100 transition-colors duration-200 ${
        bannerActive ? 'pb-36' : 'pb-24'
      }`}
    >
      {/* 1. Back button at the top */}
      <div className="sticky top-0 z-30 h-14 bg-white/90 dark:bg-[#0f131b]/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="max-w-3xl mx-auto h-full px-4 sm:px-6 flex items-center">
          <button
            type="button"
            onClick={onBack}
            aria-label="Go back"
            className="min-h-[44px] min-w-[44px] -ml-2 px-2.5 rounded-xl flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <ArrowLeft className="w-5 h-5 shrink-0" />
            <span>Back</span>
          </button>
        </div>
      </div>

      <main className="max-w-2xl mx-auto px-4 sm:px-6 pt-5 pb-6 space-y-5">
        {/* 2. Selected image displayed clearly without cropping */}
        <div className="w-full flex items-center justify-center rounded-3xl bg-white dark:bg-[#12161f] p-2.5 sm:p-3 shadow-sm dark:shadow-black/40 border border-slate-200/70 dark:border-slate-800/80 overflow-hidden">
          {imgFailed ? (
            <div className="w-full aspect-[3/4] max-h-[60vh] flex flex-col items-center justify-center text-center rounded-2xl bg-slate-100 dark:bg-slate-800 p-6">
              <ImageOff className="w-8 h-8 text-slate-400 dark:text-slate-500 mb-2" />
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                Image preview unavailable
              </p>
            </div>
          ) : (
            <img
              src={prompt.imageUrl}
              alt={prompt.title}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="max-w-full max-h-[72vh] w-auto h-auto object-contain rounded-2xl block"
            />
          )}
        </div>

        {/* 3. Post title below the image + 4. Favorite / Heart button near the title */}
        <div className="flex items-start justify-between gap-4 pt-1">
          <div className="min-w-0 flex-1">
            <h1 className="text-lg sm:text-xl font-bold leading-snug tracking-tight text-slate-900 dark:text-slate-50 text-balance">
              {prompt.title}
            </h1>
            {prompt.category && (
              <p className="mt-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                {prompt.category}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => onToggleFavorite(prompt.id)}
            aria-label={isFavorite ? 'Remove from favorites' : 'Save to favorites'}
            aria-pressed={isFavorite}
            title={isFavorite ? 'Remove from Favorites' : 'Save to Favorites'}
            className={`min-w-[48px] min-h-[48px] rounded-2xl flex items-center justify-center shrink-0 transition-all duration-150 active:scale-90 cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
              isFavorite
                ? 'bg-rose-50 border-rose-200 text-rose-600 dark:bg-rose-950/50 dark:border-rose-900/70 dark:text-rose-400'
                : 'bg-white border-slate-200 text-slate-600 hover:text-rose-600 hover:border-rose-200 dark:bg-[#12161f] dark:border-slate-700/80 dark:text-slate-300 dark:hover:text-rose-400'
            }`}
          >
            <Heart
              className={`w-5 h-5 transition-transform duration-150 ${
                isFavorite ? 'fill-current scale-110' : ''
              }`}
            />
          </button>
        </div>

        {/* 5. Prompt box containing complete original English prompt */}
        <section
          aria-label="Complete AI Prompt"
          className="rounded-2xl bg-white dark:bg-[#12161f] border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Complete Prompt
            </h2>
          </div>
          <div className="p-4 sm:p-5 max-h-[340px] overflow-y-auto">
            <pre className="whitespace-pre-wrap break-words font-mono text-[13px] sm:text-sm leading-relaxed text-slate-800 dark:text-slate-200 select-text m-0">
              {prompt.prompt}
            </pre>
          </div>
        </section>

        {/* 6. Prominent "Copy Prompt" button below the prompt box (instant, zero countdown) */}
        <button
          type="button"
          onClick={handleCopy}
          className={`w-full min-h-[52px] px-6 py-3.5 rounded-2xl text-sm sm:text-base font-bold flex items-center justify-center gap-2.5 shadow-sm transition-all duration-150 active:scale-[0.985] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
            copied
              ? 'bg-emerald-600 hover:bg-emerald-600 text-white'
              : 'bg-slate-900 hover:bg-blue-600 text-white dark:bg-blue-600 dark:hover:bg-blue-500'
          }`}
        >
          {copied ? (
            <>
              <Check className="w-5 h-5 shrink-0" />
              <span>Copied Successfully!</span>
            </>
          ) : (
            <>
              <Copy className="w-5 h-5 shrink-0" />
              <span>Copy Prompt</span>
            </>
          )}
        </button>

        {/* Optional Rewarded Ad button (Android APK only, never blocks or delays Copy Prompt) */}
        {rewardedActive && (
          <button
            type="button"
            onClick={handleWatchRewarded}
            disabled={loadingRewarded}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#12161f] hover:bg-slate-50 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-300 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
          >
            <PlayCircle className="w-4 h-4 shrink-0 text-blue-600 dark:text-blue-400" />
            <span>
              {loadingRewarded
                ? 'Loading Ad...'
                : 'Watch a Short Ad to Support Piktrio'}
            </span>
          </button>
        )}
      </main>
    </div>
  );
};
