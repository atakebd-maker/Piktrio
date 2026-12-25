import React from 'react';
import { Moon, Sun } from 'lucide-react';

interface AppHeaderProps {
  isDark: boolean;
  onToggleTheme: () => void;
  onLogoClick: () => void;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  isDark,
  onToggleTheme,
  onLogoClick,
}) => {
  return (
    <header className="sticky top-0 z-30 pt-safe-top pb-2.5 bg-white/95 dark:bg-[#0f131b]/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 transition-colors duration-200">
      <div className="max-w-7xl mx-auto min-h-[56px] px-4 sm:px-6 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onLogoClick}
          aria-label="Go to Piktrio Home"
          className="flex items-center shrink-0 min-h-[48px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-xl"
        >
          <span
            className={`inline-flex items-center rounded-xl transition-colors duration-200 ${
              isDark ? 'bg-white px-3 py-1.5 shadow-sm' : ''
            }`}
          >
            <img
              src="/assets/aistudio/1000050956-removebg-preview_1d3a3740.png"
              alt="Piktrio"
              className={`${
                isDark ? 'h-9 sm:h-10' : 'h-11 sm:h-12'
              } w-auto max-w-[205px] sm:max-w-[230px] object-contain select-none`}
            />
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={isDark ? 'Switch to Day Mode' : 'Switch to Night Mode'}
          title={isDark ? 'Day Mode' : 'Night Mode'}
          className="min-w-[46px] min-h-[46px] px-3.5 rounded-xl flex items-center justify-center gap-2 bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 transition-all duration-150 active:scale-95 cursor-pointer shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          {isDark ? (
            <>
              <Sun className="w-5 h-5 text-amber-400 shrink-0" />
              <span className="text-xs font-semibold hidden sm:inline">Day Mode</span>
            </>
          ) : (
            <>
              <Moon className="w-5 h-5 text-slate-700 shrink-0" />
              <span className="text-xs font-semibold hidden sm:inline">Night Mode</span>
            </>
          )}
        </button>
      </div>
    </header>
  );
};
