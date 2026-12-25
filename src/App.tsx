import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { CheckCircle2, Heart } from 'lucide-react';
import { PromptItem, CategoryItem } from './types/prompt';
import { STORE_PROMPTS } from './data/initialPrompts';
import {
  mergeAndDeduplicatePrompts,
  buildOrderedCategories,
  filterPromptsByCategory,
} from './utils/promptCatalog';
import { useTheme } from './hooks/useTheme';
import { useFavorites } from './hooks/useFavorites';
import { AppHeader } from './components/AppHeader';
import { CategoryScroller } from './components/CategoryScroller';
import { PromptImageGrid } from './components/PromptImageGrid';
import { PromptDetailsScreen } from './components/PromptDetailsScreen';
import { BottomNavBar, AppTab } from './components/BottomNavBar';
import { UnityBannerPlacement } from './components/UnityBannerPlacement';
import {
  initUnityAds,
  isUnityAdsPlacementActive,
  trackAndMaybeShowInterstitial,
} from './services/unityAds';

export default function App() {
  const { isDark, toggleTheme } = useTheme();
  const { favoriteIds, isFavorite, toggleFavorite } = useFavorites();

  // Immediately render with bundled website prompts (fast startup, zero blank loading screen)
  const [prompts, setPrompts] = useState<PromptItem[]>(() =>
    mergeAndDeduplicatePrompts(STORE_PROMPTS, [])
  );
  const [remoteCategories, setRemoteCategories] = useState<CategoryItem[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [selectedPrompt, setSelectedPrompt] = useState<PromptItem | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === message ? null : curr));
    }, 2400);
  }, []);

  // Sync URL route (supports direct /prompt/:id links and browser/Android Back button)
  const syncFromLocation = useCallback((items: PromptItem[]) => {
    const pathname = window.location.pathname;
    const searchParams = new URLSearchParams(window.location.search);

    let promptId = searchParams.get('prompt') || searchParams.get('p');
    if (!promptId && pathname.startsWith('/prompt/')) {
      promptId = decodeURIComponent(pathname.replace('/prompt/', '').replace(/\/$/, ''));
    }

    if (promptId) {
      const match = items.find((p) => p.id === promptId);
      if (match) {
        setSelectedPrompt(match);
        document.title = `${match.title} – Piktrio`;
        return;
      }
    }

    setSelectedPrompt(null);
    if (pathname === '/favorites' || searchParams.get('tab') === 'favorites') {
      setActiveTab('favorites');
      document.title = 'Favorites – Piktrio';
    } else {
      setActiveTab('home');
      document.title = 'Piktrio – AI Trending Image Prompts';
    }

    const catParam = searchParams.get('category') || searchParams.get('c');
    if (catParam) {
      setSelectedCategoryId(catParam.toLowerCase().trim());
    }
  }, []);

  useEffect(() => {
    syncFromLocation(prompts);
    const onPopState = () => syncFromLocation(prompts);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prompts]);

  // Live content synchronization from Piktrio's Firestore backend (read-only, non-blocking)
  useEffect(() => {
    let cancelled = false;
    let unsubPrompts: (() => void) | null = null;
    let unsubCategories: (() => void) | null = null;

    Promise.all([import('./services/firebase'), import('./services/promptService')])
      .then(([{ testConnection }, { subscribeToPrompts, subscribeToCategories }]) => {
        if (cancelled) return;

        testConnection().catch(() => {});

        unsubPrompts = subscribeToPrompts(
          (remoteItems) => {
            if (cancelled) return;
            const merged = mergeAndDeduplicatePrompts(STORE_PROMPTS, remoteItems);
            setPrompts(merged);
          },
          () => {
            // Fallback to live website JSON feed if Firestore is temporarily unreachable
            fetch('https://piktrio.vercel.app/prompts.json', { cache: 'no-store' })
              .then((res) => (res.ok ? res.json() : null))
              .then((data) => {
                if (cancelled || !data || !Array.isArray(data.prompts)) return;
                setPrompts(mergeAndDeduplicatePrompts(STORE_PROMPTS, data.prompts));
              })
              .catch(() => {
                // Keep bundled/cached prompts silently if completely offline
              });
          }
        );

        unsubCategories = subscribeToCategories(
          (cats) => {
            if (cancelled) return;
            setRemoteCategories(cats);
          },
          () => {
            // Keep derived categories silently if offline
          }
        );
      })
      .catch(() => {
        // Keep bundled website prompts when offline
      });

    return () => {
      cancelled = true;
      unsubPrompts?.();
      unsubCategories?.();
    };
  }, []);

  // Initialize native Unity Ads bridge on mount (no-op in normal web browsers)
  useEffect(() => {
    initUnityAds().catch(() => {});
  }, []);

  // Build ordered categories: All -> Trending -> all existing website categories (+ future ones)
  const categories = useMemo(
    () => buildOrderedCategories(prompts, remoteCategories),
    [prompts, remoteCategories]
  );

  // Guard against stale selected category IDs
  const activeCategoryId = useMemo(() => {
    const exists = categories.some((c) => c.id === selectedCategoryId);
    return exists ? selectedCategoryId : 'all';
  }, [categories, selectedCategoryId]);

  const displayedPrompts = useMemo(
    () => filterPromptsByCategory(prompts, activeCategoryId),
    [prompts, activeCategoryId]
  );

  const favoritePrompts = useMemo(() => {
    const map = new Map(prompts.map((p) => [p.id, p]));
    return favoriteIds
      .map((id) => map.get(id))
      .filter((item): item is PromptItem => Boolean(item));
  }, [prompts, favoriteIds]);

  const handleOpenPrompt = useCallback((prompt: PromptItem) => {
    setSelectedPrompt(prompt);
    document.title = `${prompt.title} – Piktrio`;
    window.history.pushState(
      { promptId: prompt.id },
      '',
      `/prompt/${encodeURIComponent(prompt.id)}`
    );
  }, []);

  const handleBackFromDetails = useCallback(() => {
    trackAndMaybeShowInterstitial().catch(() => {});
    if (window.history.state && window.history.state.promptId) {
      window.history.back();
      return;
    }
    setSelectedPrompt(null);
    if (activeTab === 'favorites') {
      window.history.replaceState({}, '', '/?tab=favorites');
      document.title = 'Favorites – Piktrio';
    } else {
      const nextUrl =
        activeCategoryId === 'all'
          ? '/'
          : `/?category=${encodeURIComponent(activeCategoryId)}`;
      window.history.replaceState({}, '', nextUrl);
      document.title = 'Piktrio – AI Trending Image Prompts';
    }
  }, [activeTab, activeCategoryId]);

  const handleSelectCategory = useCallback((categoryId: string) => {
    setSelectedCategoryId(categoryId);
    setActiveTab('home');
    setSelectedPrompt(null);
    const nextUrl =
      categoryId === 'all' ? '/' : `/?category=${encodeURIComponent(categoryId)}`;
    window.history.replaceState({}, '', nextUrl);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleChangeTab = useCallback(
    (tab: AppTab) => {
      setSelectedPrompt(null);
      setActiveTab(tab);
      if (tab === 'favorites') {
        window.history.pushState({}, '', '/?tab=favorites');
        document.title = 'Favorites – Piktrio';
      } else {
        const nextUrl =
          activeCategoryId === 'all'
            ? '/'
            : `/?category=${encodeURIComponent(activeCategoryId)}`;
        window.history.pushState({}, '', nextUrl);
        document.title = 'Piktrio – AI Trending Image Prompts';
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [activeCategoryId]
  );

  const handleLogoClick = useCallback(() => {
    setSelectedPrompt(null);
    setActiveTab('home');
    setSelectedCategoryId('all');
    window.history.pushState({}, '', '/');
    document.title = 'Piktrio – AI Trending Image Prompts';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleToggleFavorite = useCallback(
    (promptId: string) => {
      const currentlySaved = isFavorite(promptId);
      toggleFavorite(promptId);
      showToast(currentlySaved ? 'Removed from Favorites' : 'Saved to Favorites');
    },
    [isFavorite, toggleFavorite, showToast]
  );

  const bannerActive = isUnityAdsPlacementActive('homeBanner');

  return (
    <div className="min-h-screen bg-[#fafafa] dark:bg-[#090b10] text-slate-900 dark:text-slate-100 transition-colors duration-200">
      {selectedPrompt ? (
        <PromptDetailsScreen
          prompt={selectedPrompt}
          isFavorite={isFavorite(selectedPrompt.id)}
          onToggleFavorite={handleToggleFavorite}
          onBack={handleBackFromDetails}
          onCopied={() => showToast('Copied Successfully!')}
          onRewardedComplete={() => showToast('Thank you for supporting Piktrio!')}
        />
      ) : (
        <div
          className={`min-h-screen flex flex-col ${
            bannerActive ? 'pb-36' : 'pb-20'
          }`}
        >
          <AppHeader
            isDark={isDark}
            onToggleTheme={toggleTheme}
            onLogoClick={handleLogoClick}
          />

          {activeTab === 'home' ? (
            <main className="flex-1 w-full">
              <CategoryScroller
                categories={categories}
                selectedCategoryId={activeCategoryId}
                onSelectCategory={handleSelectCategory}
              />

              {/* Tagline Section */}
              <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-3 pb-4">
                <h1 className="text-[15px] sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance leading-snug">
                  Discover Trending AI Prompts. Create Extraordinary Images.
                </h1>
              </section>

              {/* Clean 2-column mobile / responsive desktop image-only grid */}
              <section
                aria-label="Prompt gallery"
                className="max-w-7xl mx-auto px-4 sm:px-6"
              >
                {displayedPrompts.length > 0 ? (
                  <PromptImageGrid
                    prompts={displayedPrompts}
                    onOpenPrompt={handleOpenPrompt}
                  />
                ) : (
                  <div className="py-16 text-center">
                    <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                      No prompts available in this category yet.
                    </p>
                    <button
                      type="button"
                      onClick={() => handleSelectCategory('all')}
                      className="mt-4 min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-blue-600 text-white text-sm font-semibold cursor-pointer"
                    >
                      View All Prompts
                    </button>
                  </div>
                )}
              </section>
            </main>
          ) : (
            <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-5">
              <div className="mb-4 flex items-baseline justify-between">
                <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Favorites
                </h1>
                {favoritePrompts.length > 0 && (
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                    {favoritePrompts.length} saved
                  </span>
                )}
              </div>

              {favoritePrompts.length > 0 ? (
                <PromptImageGrid
                  prompts={favoritePrompts}
                  onOpenPrompt={handleOpenPrompt}
                />
              ) : (
                <div className="py-20 flex flex-col items-center justify-center text-center max-w-xs mx-auto">
                  <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mb-4">
                    <Heart className="w-6 h-6 text-slate-400 dark:text-slate-500" />
                  </div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-1.5">
                    No favorites yet
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mb-5 leading-relaxed">
                    Open any image and tap the heart icon to save prompts here.
                  </p>
                  <button
                    type="button"
                    onClick={() => handleChangeTab('home')}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-blue-600 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    Explore Prompts
                  </button>
                </div>
              )}
            </main>
          )}
        </div>
      )}

      {/* Persistent Live Unity Banner (Android APK only; renders nothing on web browsers) */}
      <UnityBannerPlacement placement="homeBanner" docked bottomOffsetDp={58} />

      <BottomNavBar activeTab={activeTab} onChangeTab={handleChangeTab} />

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs sm:text-sm font-semibold shadow-lg flex items-center gap-2 whitespace-nowrap pointer-events-none ${
            bannerActive ? 'bottom-32' : 'bottom-20'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 dark:text-emerald-600 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
