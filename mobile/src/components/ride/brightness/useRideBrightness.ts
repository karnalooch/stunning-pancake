import { useCallback, useEffect, useReducer, useState } from 'react';
import { screenBrightness } from '../../../services/screenBrightness';

export const MIN_DAY = 0.25;
export const MIN_NIGHT = 0.1;
/**
 * Where the knob waits when the phone does not tell how bright it is (automatic brightness), by
 * day and by night. To be tried on the phone in the sun and after dark.
 */
export const START_DAY = 0.8;
export const START_NIGHT = 0.3;

/** The choice of this ride, in memory only: after a crash or restart the ride starts on "Auto". */
let chosen: number | null = null;

/** The ride has ended: the next one starts on "Auto". */
export function forgetRideBrightness() {
  chosen = null;
}

/**
 * The chosen level is on the window only while the ride screen is in use (`active`). Every other
 * moment (another screen, background, STOP, an error that removes the screen) gives it back.
 */
export function useRideBrightness(available: boolean, active: boolean, night: boolean) {
  const [failed, setFailed] = useState(false);
  const [, changed] = useReducer((n: number) => n + 1, 0);
  const min = night ? MIN_NIGHT : MIN_DAY;

  const fail = useCallback(() => {
    void screenBrightness.restore();
    setFailed(true);
  }, []);

  useEffect(() => {
    if (active && !failed && chosen != null) void screenBrightness.set(Math.max(chosen, min)).catch(fail);
    // Also removes what an earlier JavaScript of the same window may have left.
    else void screenBrightness.restore();
  }, [active, failed, min, fail]);

  useEffect(() => () => void screenBrightness.restore(), []);

  return {
    failed,
    min,
    start: night ? START_NIGHT : START_DAY,
    /** null: "Auto". */
    level: chosen == null ? null : Math.max(chosen, min),
    setLevel(level: number) {
      if (!active || !available || failed) return;
      chosen = Math.min(1, Math.max(min, level));
      changed();
      void screenBrightness.set(chosen).catch(fail);
    },
    setAuto() {
      chosen = null;
      changed();
      void screenBrightness.restore();
    },
  };
}
