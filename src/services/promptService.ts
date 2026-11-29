import {
  collection,
  doc,
  getDocs,
  setDoc,
  deleteDoc,
  updateDoc,
  increment,
  onSnapshot,
  query,
  orderBy,
  Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { PromptItem, CategoryItem } from '../types/prompt';
import { PROMPTPIN_CATEGORIES, STORE_PROMPTS, HIDDEN_PROMPT_IDS } from '../data/initialPrompts';

const PROMPTS_COLLECTION = 'prompts';
const CATEGORIES_COLLECTION = 'categories';

/**
 * Ensures active categories are available in Firestore without redundant writes on every boot
 */
export async function seedCategoriesIfEmpty(): Promise<void> {
  try {
    try {
      if (sessionStorage.getItem('piktrio_cats_seeded_v2')) return;
    } catch {
      // ignore storage errors
    }

    const categoriesRef = collection(db, CATEGORIES_COLLECTION);
    const existingCategories = await getDocs(categoriesRef);
    const existingIds = new Set(existingCategories.docs.map((d) => d.id));

    const validIds = new Set(PROMPTPIN_CATEGORIES.map((c) => c.id));
    for (const d of existingCategories.docs) {
      if (!validIds.has(d.id)) {
        await deleteDoc(d.ref);
      }
    }

    for (const cat of PROMPTPIN_CATEGORIES) {
      if (!existingIds.has(cat.id)) {
        await setDoc(doc(db, CATEGORIES_COLLECTION, cat.id), cat);
      }
    }

    try {
      sessionStorage.setItem('piktrio_cats_seeded_v2', '1');
    } catch {
      // ignore storage errors
    }
  } catch (err) {
    console.warn('Categories init notice:', err);
  }
}

/**
 * Seeds missing STORE_PROMPTS into Firestore once per session
 */
export async function seedPromptsIfEmpty(): Promise<void> {
  try {
    try {
      if (sessionStorage.getItem('piktrio_prompts_seeded_v2')) return;
    } catch {
      // ignore storage errors
    }

    const promptsRef = collection(db, PROMPTS_COLLECTION);
    const existing = await getDocs(promptsRef);
    const existingMap = new Map(existing.docs.map((d) => [d.id, d.data() as PromptItem]));

    for (const prompt of STORE_PROMPTS) {
      const curr = existingMap.get(prompt.id);
      if (!curr) {
        await setDoc(doc(db, PROMPTS_COLLECTION, prompt.id), prompt);
      } else if (
        curr.title !== prompt.title ||
        curr.prompt !== prompt.prompt ||
        curr.description !== prompt.description
      ) {
        await updateDoc(doc(db, PROMPTS_COLLECTION, prompt.id), {
          title: prompt.title,
          prompt: prompt.prompt,
          description: prompt.description,
          tags: prompt.tags || [],
        });
      }
    }

    try {
      sessionStorage.setItem('piktrio_prompts_seeded_v2', '1');
    } catch {
      // ignore storage errors
    }
  } catch (err) {
    console.warn('Prompts seeding notice:', err);
  }
}

/**
 * Real-time listener for all prompts from Firestore
 */
export function subscribeToPrompts(
  onData: (prompts: PromptItem[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const promptsRef = collection(db, PROMPTS_COLLECTION);
  const q = query(promptsRef, orderBy('createdAt', 'desc'));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: PromptItem[] = [];
      snapshot.forEach((docSnap) => {
        if (HIDDEN_PROMPT_IDS.has(docSnap.id)) return;
        const data = docSnap.data() as PromptItem;
        items.push({
          ...data,
          id: docSnap.id,
        });
      });
      onData(items);
    },
    (error) => {
      console.warn('Subscription notice on prompts (operating with local/cache data):', error.message);
      if (onError) onError(error);
    }
  );
}

/**
 * Real-time listener for categories from Firestore
 */
export function subscribeToCategories(
  onData: (categories: CategoryItem[]) => void
): Unsubscribe {
  const categoriesRef = collection(db, CATEGORIES_COLLECTION);
  return onSnapshot(
    categoriesRef,
    (snapshot) => {
      if (snapshot.empty) {
        onData(PROMPTPIN_CATEGORIES);
        return;
      }
      const items: CategoryItem[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as CategoryItem;
        items.push({
          ...data,
          id: docSnap.id,
        });
      });
      onData(items.length > 0 ? items : PROMPTPIN_CATEGORIES);
    },
    (error) => {
      console.warn('Categories subscription notice:', error);
      onData(PROMPTPIN_CATEGORIES);
    }
  );
}

/**
 * Increment like counter for a prompt in Firestore
 */
export async function likePrompt(promptId: string): Promise<void> {
  const docRef = doc(db, PROMPTS_COLLECTION, promptId);
  try {
    await updateDoc(docRef, {
      likesCount: increment(1),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${PROMPTS_COLLECTION}/${promptId}`);
  }
}

/**
 * Increment copy counter for a prompt in Firestore
 */
export async function recordPromptCopy(promptId: string): Promise<void> {
  const docRef = doc(db, PROMPTS_COLLECTION, promptId);
  try {
    await updateDoc(docRef, {
      copyCount: increment(1),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${PROMPTS_COLLECTION}/${promptId}`);
  }
}

/**
 * Increment view counter for a prompt in Firestore
 */
export async function recordPromptView(promptId: string): Promise<void> {
  const docRef = doc(db, PROMPTS_COLLECTION, promptId);
  try {
    await updateDoc(docRef, {
      viewsCount: increment(1),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${PROMPTS_COLLECTION}/${promptId}`);
  }
}
