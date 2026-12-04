import React, { useState, useEffect, useCallback } from 'react';
import { X, Clock, CheckCircle2, Sparkles, ArrowRight } from 'lucide-react';
import { AdBanner, HIDE_ALL_ADS } from './AdBanner';
import { PromptItem } from '../types/prompt';

interface InterstitialAdModalProps {
  isOpen: boolean;
  prompt?: PromptItem | null;
  onClose: () => void;
  onUnlockSuccess: () => void;
}

const TOTAL_AD_SLOTS = 2;
const TOTAL_DURATION_SECONDS = 13; // 3s popup/loading + 10s full-screen ad = 13s single unified timer
const FULLSCREEN_AD_SECONDS = 10;

export const InterstitialAdModal: React.FC<InterstitialAdModalProps> = ({
  isOpen,
  prompt,
  onClose,
  onUnlockSuccess,
}) => {
  const [countdown, setCountdown] = useState<number>(TOTAL_DURATION_SECONDS);
  const [canClose, setCanClose] = useState<boolean>(false);
  const [slotStatuses, setSlotStatuses] = useState<boolean[]>(() =>
    Array(TOTAL_AD_SLOTS).fill(false)
  );

  const handleSlotStatus = useCallback((index: number, hasAd: boolean) => {
    setSlotStatuses((prev) => {
      if (prev[index] === hasAd) return prev;
      const next = [...prev];
      next[index] = hasAd;
      return next;
    });
  }, []);

  const onSlot0 = useCallback((v: boolean) => handleSlotStatus(0, v), [handleSlotStatus]);
  const onSlot1 = useCallback((v: boolean) => handleSlotStatus(1, v), [handleSlotStatus]);

  // Reset single 13s timer and ad slot state whenever opened
  useEffect(() => {
    if (isOpen) {
      setCountdown(TOTAL_DURATION_SECONDS);
      setCanClose(false);
      setSlotStatuses(Array(TOTAL_AD_SLOTS).fill(false));
    }
  }, [isOpen]);

  // Single continuous 13-second countdown timer
  useEffect(() => {
    if (HIDE_ALL_ADS || !isOpen || canClose) return;

    if (countdown > 0) {
      const timer = window.setTimeout(() => {
        setCountdown((prev) => prev - 1);
      }, 1000);
      return () => window.clearTimeout(timer);
    } else {
      setCanClose(true);
    }
  }, [isOpen, countdown, canClose]);

  const handleCloseAndUnlock = () => {
    if (!canClose) return;
    onUnlockSuccess();
    onClose();
  };

  if (HIDE_ALL_ADS || !isOpen) return null;

  const isPopupPhase = countdown > FULLSCREEN_AD_SECONDS; // First 3s (13, 12, 11): pre-ad popup & loading phase
  const anyAdLoaded = slotStatuses.some(Boolean);
  const progressPercent = canClose
    ? 100
    : ((TOTAL_DURATION_SECONDS - countdown) / TOTAL_DURATION_SECONDS) * 100;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sponsored Advertisement"
      className={
        isPopupPhase
          ? 'fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-200'
          : 'fixed inset-0 z-50 w-full h-full bg-[#fafafa] text-zinc-950 flex flex-col justify-between overflow-y-auto animate-in fade-in duration-200'
      }
    >
      {/* Pre-Ad Centered Popup (First 3 seconds: 13s -> 11s while ads preload naturally) */}
      {isPopupPhase && (
        <div className="w-full max-w-md bg-white text-zinc-950 rounded-3xl border border-zinc-200 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
          <div className="px-5 py-4 border-b border-zinc-100 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-zinc-950">
              <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
              <span>Opening Prompt</span>
            </div>
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold">
              <Clock className="w-3.5 h-3.5 animate-spin text-amber-600" />
              <span>{countdown}s</span>
            </div>
          </div>

          <div className="p-5 flex flex-col items-center text-center gap-3.5">
            {prompt?.imageUrl && (
              <div className="w-24 h-28 rounded-xl bg-zinc-50 border border-zinc-200 p-1 flex items-center justify-center overflow-hidden">
                <img
                  src={prompt.imageUrl}
                  alt={prompt.title}
                  referrerPolicy="no-referrer"
                  className="max-w-full max-h-full object-contain rounded-lg"
                />
              </div>
            )}

            {prompt?.title && (
              <h3 className="text-sm font-bold text-zinc-950 line-clamp-2 leading-snug">
                {prompt.title}
              </h3>
            )}

            <div className="flex items-center justify-center gap-2 text-xs font-semibold text-zinc-600">
              <div className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin shrink-0" />
              <span>Loading sponsored advertisement...</span>
            </div>

            <div className="w-full bg-zinc-200 rounded-full h-1.5 overflow-hidden border border-zinc-200 mt-1">
              <div
                className="h-full bg-blue-600 transition-all duration-1000 ease-linear rounded-full"
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            <p className="text-[11px] text-zinc-500">
              Your prompt will unlock in <span className="font-bold text-zinc-900">{countdown} seconds</span>.
            </p>
          </div>
        </div>
      )}

      {/* Full-Screen Top Sticky Header (Visible during 10s -> 0s full-screen phase) */}
      {!isPopupPhase && (
        <div className="w-full bg-white/95 backdrop-blur-md border-b border-zinc-200 sticky top-0 z-20">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-3.5 pb-3">
            <div className="w-full flex items-center justify-between mb-2.5">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-zinc-950">
                <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
                <span>Sponsored Advertisement</span>
              </div>

              {canClose ? (
                <button
                  onClick={handleCloseAndUnlock}
                  aria-label="Skip ad and view prompt"
                  className="flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold transition-all cursor-pointer shadow-md shadow-emerald-600/20 transform active:scale-95 animate-pulse"
                  title="Skip Ad & View Full Prompt"
                >
                  <span>Skip Ad</span>
                  <X className="w-4 h-4 stroke-[2.5]" />
                </button>
              ) : (
                <div className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold shadow-2xs">
                  <Clock className="w-3.5 h-3.5 animate-spin text-amber-600" />
                  <span>Skip in {countdown}s</span>
                </div>
              )}
            </div>

            <div className="w-full bg-zinc-200 rounded-full h-1.5 overflow-hidden border border-zinc-200">
              <div
                className={`h-full transition-all duration-1000 ease-linear rounded-full ${
                  canClose ? 'bg-emerald-500 w-full' : 'bg-blue-600'
                }`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Keep AdBanners mounted continuously from t=0 so they preload during the 3s popup and appear naturally at 10s */}
      <div
        aria-hidden={isPopupPhase}
        className={
          isPopupPhase
            ? 'fixed top-0 left-0 right-0 flex flex-wrap justify-center items-start gap-2 opacity-0 pointer-events-none -z-10 overflow-hidden'
            : 'w-full max-w-4xl mx-auto flex-1 flex flex-col items-center justify-center gap-4 px-4 py-5'
        }
      >
        {/* Strictly 2 Large (300x250) Ads Only */}
        <AdBanner format="300x250" label="Sponsored Ad" className="my-0" priorityPrimary onStatusChange={onSlot0} />
        <AdBanner format="300x250" label="Sponsored Partner" className="my-0" priorityPrimary onStatusChange={onSlot1} />

        {!isPopupPhase && !anyAdLoaded && (
          <div className="w-full max-w-md rounded-2xl bg-white border border-zinc-200 shadow-xs px-5 py-7 text-center">
            <Sparkles className="w-7 h-7 text-blue-600 mx-auto mb-2.5" />
            <p className="text-sm sm:text-base font-bold text-zinc-950 mb-1">Preparing Your AI Prompt</p>
            <p className="text-xs sm:text-sm text-zinc-500 leading-relaxed">
              Your prompt preview and copy guide are unlocking automatically.
            </p>
          </div>
        )}
      </div>

      {/* Bottom Sticky Skip & Unlock Footer (Visible during 10s -> 0s full-screen phase) */}
      {!isPopupPhase && (
        <div className="w-full bg-white/95 backdrop-blur-md border-t border-zinc-200 sticky bottom-0 z-20">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 py-4 text-center">
            {canClose ? (
              <div className="flex flex-col items-center gap-2.5">
                <p className="text-xs text-emerald-700 font-bold flex items-center justify-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Ready! Click below to skip ad and view prompt.</span>
                </p>
                <button
                  onClick={handleCloseAndUnlock}
                  className="w-full max-w-md py-3.5 px-5 rounded-xl bg-zinc-900 hover:bg-emerald-600 text-white font-bold text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg cursor-pointer transform active:scale-[0.99] transition-all"
                >
                  <span>Skip Ad &amp; View Prompt</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <p className="text-xs sm:text-sm text-zinc-500 font-medium py-1">
                You can skip this ad in <span className="font-bold text-zinc-950">{countdown} seconds</span> to view full photo prompt details.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
