import { AppState } from 'react-native';

/**
 * Wait before a repetition. True after `ms`; false at once when the app is, or goes, off the
 * screen: React Native stops its timers there, so whoever waited would hold its ride until the
 * app is opened again (#650). The caller then gives up; the data waits in its queue.
 */
export function waitOnScreen(ms: number): Promise<boolean> {
  if (AppState.currentState === 'background') return Promise.resolve(false);
  return new Promise((resolve) => {
    const done = (waited: boolean) => {
      clearTimeout(timer);
      leaving?.remove();
      resolve(waited);
    };
    const timer = setTimeout(() => done(true), ms);
    const leaving = AppState.addEventListener('change', (next) => {
      if (next === 'background') done(false);
    });
  });
}
