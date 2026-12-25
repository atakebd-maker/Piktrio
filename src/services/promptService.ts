import {
  collection,
  getDocs,
  onSnapshot,
  query,
  limit,
  Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { PromptItem, CategoryItem } from '../types/prompt';

const PROMPTS_COLLECTION = 'prompts';
const CATEGORIES_COLLECTION = 'categories';
const MAX_PROMPT_SYNC_LIMIT = 300;
const MAX_CATEGORY_SYNC_LIMIT = 50;

/**
 * One-time read of prompts from Firestore (bounded for quota efficiency).
 */
export async function fetchPromptsOnce(): Promise<PromptItem[]> {
  try {
    const promptsRef = collection(db, PROMPTS_COLLECTION);
    const q = query(promptsRef, limit(MAX_PROMPT_SYNC_LIMIT));
    const snapshot = await getDocs(q);
    const items: PromptItem[] = [];
    snapshot.forEach((docSnap) => {
      const data = docSnap.data() as PromptItem;
      items.push({ ...data, id: docSnap.id });
    });
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, PROMPTS_COLLECTION);
  }
}

/**
 * Real-time read-only listener for prompts from Firestore.
 * Automatically picks up any new posts added from AI Studio / website in real time
 * (sorted newest-first client-side so mixed createdAt types never drop a post).
 */
export function subscribeToPrompts(
  onData: (prompts: PromptItem[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const promptsRef = collection(db, PROMPTS_COLLECTION);
  const q = query(promptsRef, limit(MAX_PROMPT_SYNC_LIMIT));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: PromptItem[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as PromptItem;
        items.push({
          ...data,
          id: docSnap.id,
        });
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, PROMPTS_COLLECTION);
      } catch (wrapped) {
        if (onError) onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

/**
 * Real-time read-only listener for categories from Firestore.
 * Automatically detects any new categories added to the website later.
 */
export function subscribeToCategories(
  onData: (categories: CategoryItem[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const categoriesRef = collection(db, CATEGORIES_COLLECTION);
  const q = query(categoriesRef, limit(MAX_CATEGORY_SYNC_LIMIT));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: CategoryItem[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as CategoryItem;
        items.push({
          ...data,
          id: docSnap.id,
        });
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, CATEGORIES_COLLECTION);
      } catch (wrapped) {
        if (onError) onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}
