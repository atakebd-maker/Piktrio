import React, { useState } from 'react';
import { ImageOff } from 'lucide-react';
import { PromptItem } from '../types/prompt';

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
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4 items-start">
      {prompts.map((prompt) => (
        <PromptImageTile
          key={prompt.id}
          prompt={prompt}
          onOpenPrompt={onOpenPrompt}
        />
      ))}
    </div>
  );
};
