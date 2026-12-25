import { CategoryItem, PromptItem } from '../types/prompt';
import {
  HIDDEN_PROMPT_IDS,
  PROMPTPIN_CATEGORIES,
  promptMatchesCategory,
} from '../data/initialPrompts';

export const TRENDING_LIMIT = 12;

export function getPromptTimestamp(p: Pick<PromptItem, 'createdAt'>): number {
  if (!p.createdAt) return 0;
  if (typeof p.createdAt === 'number') return p.createdAt;
  if (typeof p.createdAt === 'string') {
    const parsed = Date.parse(p.createdAt);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  const maybeTs = p.createdAt as unknown as {
    toMillis?: () => number;
    seconds?: number;
  };
  if (typeof maybeTs.toMillis === 'function') {
    return maybeTs.toMillis();
  }
  if (typeof maybeTs.seconds === 'number') {
    return maybeTs.seconds * 1000;
  }
  return 0;
}

function normalizeImageKey(url: string): string {
  return (url || '').trim().toLowerCase();
}

function normalizeCreatedAt(value: PromptItem['createdAt']): string {
  if (typeof value === 'string') return value;
  const ms = getPromptTimestamp({ createdAt: value });
  return ms > 0 ? new Date(ms).toISOString() : '';
}

/**
 * Merges bundled website prompts with live Firestore (or JSON feed) prompts.
 * - Preserves 100% of original titles, prompts, images, and categories.
 * - Removes duplicate posts (including auto-generated Firestore ID clones of the same image).
 * - Excludes hidden duplicate prompt IDs.
 * - Always sorts newest first by upload date.
 */
export function mergeAndDeduplicatePrompts(
  localPrompts: PromptItem[],
  remotePrompts: PromptItem[]
): PromptItem[] {
  const byId = new Map<string, PromptItem>();
  const localIds = new Set(localPrompts.map((p) => p.id));

  // Add canonical bundled website posts first
  for (const p of localPrompts) {
    if (HIDDEN_PROMPT_IDS.has(p.id)) continue;
    byId.set(p.id, {
      ...p,
      createdAt: normalizeCreatedAt(p.createdAt),
    });
  }

  // Merge remote posts (preserving canonical local copy for shared IDs, adding any new remote posts verbatim)
  for (const remote of remotePrompts) {
    if (!remote?.id || HIDDEN_PROMPT_IDS.has(remote.id)) continue;
    const normalizedRemote: PromptItem = {
      ...remote,
      createdAt: normalizeCreatedAt(remote.createdAt),
      tags: Array.isArray(remote.tags) ? remote.tags : [],
    };
    const existing = byId.get(remote.id);
    if (existing) {
      byId.set(remote.id, {
        ...normalizedRemote,
        ...existing,
      });
    } else {
      byId.set(remote.id, normalizedRemote);
    }
  }

  // Deduplicate by exact imageUrl (prefer canonical slug-based local IDs over random Firestore auto-IDs)
  const seenImages = new Map<string, PromptItem>();
  const noImageItems: PromptItem[] = [];

  for (const item of byId.values()) {
    const imgKey = normalizeImageKey(item.imageUrl);
    if (!imgKey) {
      noImageItems.push(item);
      continue;
    }

    const prev = seenImages.get(imgKey);
    if (!prev) {
      seenImages.set(imgKey, item);
      continue;
    }

    const prevIsLocal = localIds.has(prev.id);
    const currIsLocal = localIds.has(item.id);
    if (currIsLocal && !prevIsLocal) {
      seenImages.set(imgKey, item);
    } else if (!prevIsLocal && !currIsLocal) {
      // Keep the newer record if both are purely remote
      if (getPromptTimestamp(item) > getPromptTimestamp(prev)) {
        seenImages.set(imgKey, item);
      }
    }
  }

  return [...seenImages.values(), ...noImageItems].sort(
    (a, b) => getPromptTimestamp(b) - getPromptTimestamp(a)
  );
}

function slugifyCategory(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/&/g, ' ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Builds the category navigation list strictly in required order:
 *   1. All
 *   2. Trending
 *   3. All other existing website categories (plus any new categories discovered dynamically)
 * Never invents categories.
 */
export function buildOrderedCategories(
  prompts: PromptItem[],
  remoteCategories: CategoryItem[] = []
): CategoryItem[] {
  const byId = new Map<string, CategoryItem>();

  const register = (cat: CategoryItem) => {
    const cleanName = (cat.name || '').trim();
    const cleanId = (cat.id || slugifyCategory(cleanName)).toLowerCase().trim();
    if (!cleanId || !cleanName) return;
    if (cleanId === 'all' || cleanId === 'trending') return;
    if (!byId.has(cleanId)) {
      byId.set(cleanId, {
        id: cleanId,
        name: cleanName,
        description: cat.description || `${cleanName} AI photo prompts`,
      });
    }
  };

  // Preserve original website category order first
  for (const cat of PROMPTPIN_CATEGORIES) {
    register(cat);
  }

  // Add any future categories created in Firestore's categories collection
  for (const cat of remoteCategories) {
    register(cat);
  }

  // Dynamically detect any new category string attached to a newly added prompt
  for (const prompt of prompts) {
    const name = (prompt.category || '').trim();
    if (!name) continue;
    const id = slugifyCategory(name);
    if (!id || id === 'all' || id === 'trending') continue;
    const alreadyMatched = Array.from(byId.values()).some(
      (c) =>
        c.id === id ||
        c.name.toLowerCase() === name.toLowerCase() ||
        promptMatchesCategory(prompt, c.id)
    );
    if (!alreadyMatched) {
      register({ id, name, description: `${name} AI photo prompts` });
    }
  }

  // Only keep categories that actually contain at least 1 prompt
  const nonEmptyCategories = Array.from(byId.values()).filter((cat) =>
    prompts.some((p) => promptMatchesCategory(p, cat.id))
  );

  return [
    { id: 'all', name: 'All', description: 'All AI image prompts' },
    {
      id: 'trending',
      name: 'Trending',
      description: 'Latest 12 most recently uploaded prompts',
    },
    ...nonEmptyCategories,
  ];
}

/**
 * Filters prompts according to the selected category:
 * - 'all': all posts sorted newest first
 * - 'trending': strictly the 12 newest posts by upload date
 * - any other category: posts matching that category, sorted newest first
 */
export function filterPromptsByCategory(
  prompts: PromptItem[],
  categoryId: string
): PromptItem[] {
  const sorted = [...prompts].sort(
    (a, b) => getPromptTimestamp(b) - getPromptTimestamp(a)
  );
  const sel = (categoryId || 'all').toLowerCase().trim();

  if (sel === 'all') {
    return sorted;
  }

  if (sel === 'trending') {
    return sorted.slice(0, TRENDING_LIMIT);
  }

  return sorted.filter((p) => promptMatchesCategory(p, sel));
}
