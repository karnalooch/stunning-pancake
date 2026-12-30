/**
 * When this run of JS got ready (#973). Two marks, because Android may start JS without a screen:
 * the code is then ready, and records a ride, long before the first screen or without any.
 */
import { monotonicNowMs } from '../services/monotonicClock';

let codeReadyAtMs: number | null = null;
let screenAtMs: number | null = null;

/** index.ts got to its end. */
export const noteCodeReady = () => void (codeReadyAtMs ??= monotonicNowMs());
/** The root of the app is on the screen. */
export const noteFirstScreen = () => void (screenAtMs ??= monotonicNowMs());

/** Since the first screen, or since the code got ready while there is none; null: not even that. */
export function readyForMs(): number | null {
  if (codeReadyAtMs === null) return null;
  return monotonicNowMs() - (screenAtMs ?? codeReadyAtMs);
}
