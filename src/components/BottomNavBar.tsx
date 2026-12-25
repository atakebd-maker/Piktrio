import React from 'react';
import { Home, Heart } from 'lucide-react';

export type AppTab = 'home' | 'favorites';

interface BottomNavBarProps {
  activeTab: AppTab;
  onChangeTab: (tab: AppTab) => void;
}

export const BottomNavBar: React.FC<BottomNavBarProps> = ({
  activeTab,
  onChangeTab,
}) => {
  return (
    <nav
      aria-label="Primary navigation"
      className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0f131b]/95 backdrop-blur-md border-t border-slate-200/80 dark:border-slate-800/80 pb-safe transition-colors duration-200"
    >
      <div className="max-w-lg mx-auto grid grid-cols-2 h-14">
        <button
          type="button"
          onClick={() => onChangeTab('home')}
          aria-current={activeTab === 'home' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 ${
            activeTab === 'home'
              ? 'text-slate-900 dark:text-blue-400'
              : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <Home
            className={`w-[22px] h-[22px] transition-transform duration-150 ${
              activeTab === 'home' ? 'fill-current/15 stroke-[2.25] scale-105' : 'stroke-[1.75]'
            }`}
          />
          <span className="text-[11px] font-semibold tracking-tight leading-none">
            Home
          </span>
        </button>

        <button
          type="button"
          onClick={() => onChangeTab('favorites')}
          aria-current={activeTab === 'favorites' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 ${
            activeTab === 'favorites'
              ? 'text-rose-600 dark:text-rose-400'
              : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <Heart
            className={`w-[22px] h-[22px] transition-transform duration-150 ${
              activeTab === 'favorites' ? 'fill-current stroke-[2.25] scale-105' : 'stroke-[1.75]'
            }`}
          />
          <span className="text-[11px] font-semibold tracking-tight leading-none">
            Favorites
          </span>
        </button>
      </div>
    </nav>
  );
};
