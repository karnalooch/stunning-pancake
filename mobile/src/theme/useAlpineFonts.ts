import { useFonts } from 'expo-font';

/** Family names registered for Instrument Sans (ALPINE IVORY, Issue #424 PR-02). */
export const ALPINE_FONT_FAMILIES = {
  regular: 'InstrumentSans-Regular',
  bold: 'InstrumentSans-Bold',
} as const;

const ALPINE_FONT_SOURCES = {
  [ALPINE_FONT_FAMILIES.regular]: require('../../assets/fonts/InstrumentSans-Regular.ttf'),
  [ALPINE_FONT_FAMILIES.bold]: require('../../assets/fonts/InstrumentSans-Bold.ttf'),
};

export interface AlpineFontsState {
  loaded: boolean;
  failed: boolean;
}

/**
 * Loads Instrument Sans in the background.
 *
 * Deliberately NON-BLOCKING (risk R-10): nothing in boot may wait for this hook
 * or depend on its result. A slow or failed load only means the family is not
 * available yet; no screen uses it until a later PR, and then must fall back to
 * the system font while `loaded` is false. Kept separate from the legacy
 * `useFonts` call in AppRoot, whose blocking behaviour is left unchanged.
 */
export function useAlpineFonts(): AlpineFontsState {
  const [loaded, error] = useFonts(ALPINE_FONT_SOURCES);
  return { loaded, failed: error != null };
}
