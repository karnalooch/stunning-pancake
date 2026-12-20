/**
 * What the rider has written but not saved as a report yet (#557). It outlives leaving the
 * screen, the death of the app and an expired session. Kept in the encrypted store of the
 * reports, one for each account; another account never gets it. The data about the phone is
 * not a part of it: only whether the rider wants to attach it.
 */
import type { FeedbackCategory } from './feedbackQueue';
import { openFeedbackStorage } from './feedbackStorage';
import { getActiveGpsOwner } from './gpsOwner';
import type { AppMmkvStorage } from './mmkvStorage';

/** Not on every letter, yet also while somebody writes without a break. */
export const DRAFT_SAVE_GAP_MS = 500;
const PREFIX = 'draft:';
const CATEGORIES: readonly unknown[] = ['BUG', 'OTHER', 'FEATURE'] satisfies FeedbackCategory[];

export interface FeedbackFormDraft {
  category: FeedbackCategory;
  message: string;
  withDiagnostics: boolean;
  /** The refused report that is being corrected. */
  corrected: string | null;
}
type StoredDraft = FeedbackFormDraft & { savedAt: number };

function read(storage: AppMmkvStorage, key: string): StoredDraft | null {
  try {
    const draft = JSON.parse(storage.getString(key) ?? 'null') as Partial<StoredDraft> | null;
    const whole =
      typeof draft?.message === 'string' &&
      CATEGORIES.includes(draft.category) &&
      typeof draft.withDiagnostics === 'boolean' &&
      (draft.corrected === null || typeof draft.corrected === 'string') &&
      typeof draft.savedAt === 'number';
    return whole ? (draft as StoredDraft) : null;
  } catch {
    return null;
  }
}

export function deleteDraft(storage: AppMmkvStorage, owner: number): void {
  storage.delete(PREFIX + owner);
}

/** Drafts of accounts that have not come back, and those nobody can read. */
export function deleteForeignDrafts(storage: AppMmkvStorage, owner: number | null, olderThan: number): void {
  for (const key of storage.getAllKeys()) {
    if (!key.startsWith(PREFIX) || key === PREFIX + owner) continue;
    const draft = read(storage, key);
    if (!draft || draft.savedAt < olderThan) storage.delete(key);
  }
}

export interface FeedbackDraftKeeper {
  /** What was left last time. */
  initial: FeedbackFormDraft | null;
  /** Writes soon; a text that is empty removes the draft. */
  update: (draft: FeedbackFormDraft) => void;
  /** Writes now what still waits. */
  flush: () => void;
  /** The text became a report. */
  clear: () => void;
}

/** `owner`: the account that opened the form; what it writes stays its own also after its session ends. */
export async function openFeedbackDraft(owner: number | null): Promise<FeedbackDraftKeeper> {
  const storage = owner == null ? null : await openFeedbackStorage();
  let pending: FeedbackFormDraft | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const write = (change: (to: AppMmkvStorage) => void) => {
    if (timer) clearTimeout(timer);
    timer = null;
    pending = null;
    try {
      if (storage) change(storage);
    } catch (error) {
      console.warn('[FEEDBACK] draft not saved', error instanceof Error ? error.name : 'unknown');
    }
  };
  const flush = () => {
    const draft = pending;
    if (!draft || owner == null) return;
    write((to) =>
      draft.message.trim()
        ? to.set(PREFIX + owner, JSON.stringify({ ...draft, savedAt: Date.now() } satisfies StoredDraft))
        : deleteDraft(to, owner),
    );
  };

  const stored = storage && owner != null && getActiveGpsOwner() === owner ? read(storage, PREFIX + owner) : null;
  return {
    initial: stored,
    update: (draft) => {
      pending = draft;
      timer ??= setTimeout(flush, DRAFT_SAVE_GAP_MS);
    },
    flush,
    clear: () => write((to) => owner != null && deleteDraft(to, owner)),
  };
}
