/**
 * Presentation switch (#424 PR-05).
 *
 * Selects between the legacy UI and the new ALPINE IVORY presentation.
 * Default is `alpine` (#470): the entry screens, Start, the ride with its pause and
 * the ride summary. The other screens have one look until their version is wired.
 * A look chosen in Settings is stored on the phone and wins over the default. Pure
 * presentation preference: it never touches ride recording or session state.
 */
import { create } from 'zustand';
import { createAppMmkv, type AppMmkvStorage } from '../services/mmkvStorage';

export type Presentation = 'legacy' | 'alpine';

export const PRESENTATION_STORAGE_KEY = 'presentation-mode';
export const DEFAULT_PRESENTATION: Presentation = 'alpine';

let storage: AppMmkvStorage | null = null;
try {
  storage = createAppMmkv();
} catch {
  storage = null;
}

function readPresentation(): Presentation {
  try {
    const stored = storage?.getString(PRESENTATION_STORAGE_KEY);
    return stored === 'alpine' || stored === 'legacy' ? stored : DEFAULT_PRESENTATION;
  } catch {
    return DEFAULT_PRESENTATION;
  }
}

interface PresentationState {
  presentation: Presentation;
  setPresentation: (presentation: Presentation) => void;
}

export const usePresentation = create<PresentationState>((set) => ({
  presentation: readPresentation(),
  setPresentation: (presentation) => {
    try {
      storage?.set(PRESENTATION_STORAGE_KEY, presentation);
    } catch {
      /* preference is best-effort; keep the in-memory value */
    }
    set({ presentation });
  },
}));
