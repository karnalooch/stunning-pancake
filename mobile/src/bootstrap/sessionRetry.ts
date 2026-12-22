/**
 * Repeats something on its own until the server can be reached again: signing
 * in (useAuthSession) and delivery after STOP (GpsSyncManager).
 *
 * One attempt at a time, on a timer that backs off to one per `maxGapMs`. Coverage
 * coming back or the app returning to the foreground only brings the next
 * attempt forward, never closer than MIN_GAP_MS to the previous one and never
 * before the server's Retry-After, so a flapping network cannot cause a loop.
 */

import { AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { errorName } from '../services/appError';

export const MIN_GAP_MS = 5_000;
const MAX_GAP_MS = 60_000;

/** Null: finished, for whatever reason. A number: not yet, wait at least this long. */
export type SessionRetryAttempt = () => Promise<number | null>;

/** Retries a task may run at once (runSessionRetriesNow). */
const onRequest = new Set<() => Promise<void>>();

/**
 * Runs at once the retries started with `onRequest` and waits for them. Android may keep the
 * timers of an app in the background frozen also while its task runs (rideDeliveryTask.ts),
 * so a sign-in waiting for coverage would wait until the app is opened.
 */
export async function runSessionRetriesNow(): Promise<void> {
  await Promise.all([...onRequest].map((runNow) => runNow()));
}

/** Returns a function that ends the retries. */
export function startSessionRetry(
  attempt: SessionRetryAttempt,
  firstWaitMs = 0,
  { label = '[AUTH] session retry', maxGapMs = MAX_GAP_MS, runOnRequest = false } = {},
): () => void {
  let stopped = false;
  let running = false;
  let wakeWhenDone = false;
  let gap = MIN_GAP_MS;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastEnd = Date.now();
  let serverWait = firstWaitMs;
  let online = true;

  const schedule = (wait: number) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void run(), wait);
    // Node/Jest only: the timer must not keep a finished process alive.
    (timer as unknown as { unref?: () => void }).unref?.();
  };

  let current: Promise<void> = Promise.resolve();
  /** One attempt; while one runs, that one. */
  const run = (): Promise<void> => {
    if (stopped || running) return current;
    current = runOnce();
    return current;
  };
  const runOnce = async () => {
    running = true;
    let wait: number | null;
    try {
      wait = await attempt();
    } catch (e) {
      console.warn(`${label} failed`, errorName(e));
      wait = 0;
    }
    running = false;
    if (stopped) return;
    if (wait == null) {
      stop();
      return;
    }
    lastEnd = Date.now();
    serverWait = wait;
    gap = wakeWhenDone ? MIN_GAP_MS : Math.min(gap * 2, maxGapMs);
    wakeWhenDone = false;
    schedule(Math.max(gap, serverWait));
  };

  const wake = () => {
    if (stopped) return;
    if (running) {
      wakeWhenDone = true;
      return;
    }
    gap = MIN_GAP_MS;
    const floor = Math.max(MIN_GAP_MS, serverWait);
    // Negative elapsed time means the device clock was moved back.
    const elapsed = Math.max(0, Date.now() - lastEnd);
    schedule(Math.max(0, floor - elapsed));
  };

  const unsubscribeNetInfo = NetInfo.addEventListener((state) => {
    const now = Boolean(state.isConnected && state.isInternetReachable !== false);
    if (now && !online) wake();
    online = now;
  });
  const appState = AppState.addEventListener('change', (next) => {
    if (next === 'active') wake();
  });

  if (runOnRequest) onRequest.add(run);

  function stop(): void {
    stopped = true;
    onRequest.delete(run);
    if (timer) clearTimeout(timer);
    unsubscribeNetInfo();
    appState?.remove();
  }

  schedule(Math.max(gap, serverWait));
  return stop;
}
