import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

/**
 * Runs `work` at once and then every `everyMs` while its screen is shown, and again right
 * after a return from the background. Nothing runs in the background.
 */
export function useWhileShown(shown: boolean, everyMs: number, work: () => void): void {
  const latest = useRef(work);
  useEffect(() => {
    latest.current = work;
  }, [work]);

  useEffect(() => {
    if (!shown) return undefined;
    let timer: ReturnType<typeof setInterval> | null = null;
    const stop = () => {
      if (timer) clearInterval(timer);
      timer = null;
    };
    const start = () => {
      if (timer) return;
      latest.current();
      timer = setInterval(() => latest.current(), everyMs);
    };
    if (AppState.currentState !== 'background') start();
    const change = AppState.addEventListener('change', (state) => (state === 'background' ? stop() : start()));
    return () => {
      stop();
      change.remove();
    };
  }, [shown, everyMs]);
}
