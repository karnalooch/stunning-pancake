/**
 * Presentation switch (#424 PR-05).
 *
 * Selects between the legacy UI and the new ALPINE IVORY presentation.
 * Default is `legacy`; nothing consumes `alpine` yet. Pure presentation
 * preference: it never touches ride recording or session state.
 */
import { create } from 'zustand';
import { createAppMmkv, type AppMmkvStorage } from '../services/mmkvStorage';

export type Presentation = 'legacy' | 'alpine';

export const PRESENTATION_STORAGE_KEY = 'presentation-mode';
export const DEFAULT_PRESENTATION: Presentation = 'legacy';

let storage: AppMmkvStorage | null = null;
try {
  storage = createAppMmkv();
} catch {
  storage = null;
}

function readPresentation(): Presentation {
  try {
    return storage?.getString(PRESENTATION_STORAGE_KEY) === 'alpine' ? 'alpine' : DEFAULT_PRESENTATION;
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
