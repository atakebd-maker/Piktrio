import { useState, useEffect, useCallback, useMemo } from 'react';

const STORAGE_KEY = 'piktrio_favorites';

function readInitialFavorites(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((id): id is string => typeof id === 'string' && id.length > 0);
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

export function useFavorites() {
  const [favoriteIds, setFavoriteIds] = useState<string[]>(readInitialFavorites);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(favoriteIds));
    } catch {
      // ignore storage errors
    }
  }, [favoriteIds]);

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const isFavorite = useCallback(
    (promptId: string) => favoriteSet.has(promptId),
    [favoriteSet]
  );

  const toggleFavorite = useCallback((promptId: string) => {
    setFavoriteIds((prev) => {
      if (prev.includes(promptId)) {
        return prev.filter((id) => id !== promptId);
      }
      return [promptId, ...prev];
    });
  }, []);

  return {
    favoriteIds,
    favoriteSet,
    isFavorite,
    toggleFavorite,
  };
}
