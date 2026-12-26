/**
 * Fixes downloaded over the internet (#560). The app only checks by itself; downloading and
 * the restart happen in one go after "Install now", and never during a ride. START is never
 * held back: when a ride begins while a fix is being downloaded, there is simply no restart.
 *
 * Started from index.ts and independent of the main screens, so that a fix which breaks them
 * can be replaced by the next one. With updates switched off in the build it only knows
 * about a crash and an open ride, so that the ride can still be ended (EndOpenRide).
 */
import { AppState } from 'react-native';
import * as Location from 'expo-location';
import * as Updates from 'expo-updates';
import { create } from 'zustand';
import { endOpenRideOnPhone, getOpenRideState, LOCATION_TASK_NAME } from '../services/GpsSyncManager';
import { initializeGpsStorage } from '../services/gpsEncryptedStorage';
import { monotonicNowMs } from '../services/monotonicClock';
import { asRideAction, isRideActionRunning, rideActionCount, setAppRestarting, subscribeRideActions } from '../services/rideActions';
import { isRideRequestInFlight } from '../services/rideRequests';
import { acceptedPatch } from './acceptedPatch';

export const CHECK_TIMEOUT_MS = 30_000;
/**
 * A request of a ride that is on its way may end; what is only waiting holds nothing back. One
 * that takes longer is cut off: each can be repeated without a loss, and that is what keeps the
 * ride safe, not this limit.
 */
export const REQUEST_WAIT_MS = 20_000;
export const CHECK_GAP_MS = 60 * 60_000;
const RESTART_TIMEOUT_MS = 15_000;

/** A number, or the code from the APK again (a signed order of the server). */
export type Fix = number | 'apk';
export interface AppUpdateState {
  fix: Fix | null;
  step: 'idle' | 'checking' | 'downloading' | 'restarting';
  /** What came of the last thing the rider asked for. */
  result: 'upToDate' | 'checkFailed' | 'installFailed' | 'afterRide' | null;
  /** "Later" until the next start of the app. */
  hidden: boolean;
  /** The main screens do not work. */
  crashed: boolean;
  rideOpen: boolean;
  /** A ride that was not ended lies on the phone, whoever started it. */
  canEndRide: boolean;
  /** How ending that ride goes. Kept here, because the screen may change meanwhile. */
  endStep: 'idle' | 'ending' | 'failed' | 'ended';
}
const INITIAL: AppUpdateState = {
  fix: null,
  step: 'idle',
  result: null,
  hidden: false,
  crashed: false,
  rideOpen: false,
  canEndRide: false,
  endStep: 'idle',
};
export const useAppUpdate = create<AppUpdateState>(() => ({ ...INITIAL }));
const set = useAppUpdate.setState;
const get = useAppUpdate.getState;

/** The fix that already lies on the phone and waits only for a restart. */
let downloaded: Fix | null = null;
let lastCheckAt = 0;
let started = false;
let watching = false;

export const areUpdatesOn = () => Updates.isEnabled;

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const note = (what: string, error: unknown) =>
  // The name only: the message can carry the address of the server.
  console.warn(`[UPDATE] ${what}`, error instanceof Error ? error.name : 'unknown');

async function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), ms);
  });
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(timer);
  }
}

const refreshRide = () => {
  const state = getOpenRideState();
  const canEndRide = state === 'active' || state === 'paused';
  const acting = isRideActionRunning();
  set({ rideOpen: acting || canEndRide, canEndRide });
  // Something else is being done with a ride: what was said about the last ending is over.
  if (acting && get().endStep !== 'ending') set({ endStep: 'idle' });
};

/** Keeps the state of the ride known, also in a build without updates. Never throws. */
export function watchRide(): Promise<void> {
  if (!watching) {
    watching = true;
    subscribeRideActions(refreshRide);
  }
  refreshRide();
  return initializeGpsStorage()
    .catch((error) => note('ride state unknown', error))
    .then(refreshRide);
}

/** "End and save the ride" outside the ride screen. Never throws: the outcome is in `endStep`. */
export async function endLeftRide(): Promise<void> {
  if (get().endStep === 'ending') return;
  set({ endStep: 'ending' });
  try {
    await asRideAction(endOpenRideOnPhone);
    set({ endStep: 'ended' });
    // During the ride nobody asked the server.
    void checkForFix();
  } catch (error) {
    console.warn('[RIDE] not ended', error instanceof Error ? error.name : 'unknown');
    set({ endStep: 'failed' });
  }
}

/**
 * With a store that cannot be read nobody knows about a ride. Then GPS decides: when it does
 * not work, nothing is being recorded, and a fix must not be locked out for good.
 */
async function mayUnknownRideBeIgnored(): Promise<boolean> {
  try {
    await initializeGpsStorage();
    return !(await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME));
  } catch (error) {
    note('GPS state unknown', error);
    return false;
  }
}

const isRideInTheWay = (ignoreUnknown: boolean) => {
  if (isRideActionRunning()) return true;
  const state = getOpenRideState();
  return state === 'unknown' ? !ignoreUnknown : state !== null;
};

/**
 * Only asks the server. `asked`: the rider wants to know the answer. By itself not during a ride
 * and not off the screen: Android may have started the app only to send a ride. Then the next
 * opening asks.
 */
export async function checkForFix({ asked = false } = {}): Promise<void> {
  if (!Updates.isEnabled || get().step !== 'idle') return;
  if (!asked && AppState.currentState !== 'active') {
    lastCheckAt = 0;
    return;
  }
  if (!asked && get().rideOpen) return;
  set({ step: 'checking', result: null });
  lastCheckAt = Date.now();
  try {
    const answer = await withTimeout(Updates.checkForUpdateAsync(), CHECK_TIMEOUT_MS);
    const fix: Fix | null = answer.isRollBackToEmbedded
      ? Updates.isEmbeddedLaunch
        ? null
        : 'apk'
      : answer.isAvailable
        ? acceptedPatch(answer.manifest)
        : null;
    set({
      fix,
      step: 'idle',
      hidden: get().hidden && fix === get().fix,
      result: asked && fix === null ? 'upToDate' : null,
    });
  } catch (error) {
    note('check failed', error);
    lastCheckAt = 0;
    set({ step: 'idle', result: asked ? 'checkFailed' : null });
  }
}

async function download(): Promise<Fix | null> {
  const got = await Updates.fetchUpdateAsync();
  if (got.isRollBackToEmbedded) return 'apk';
  // The server may have changed its answer since the check.
  return got.isNew ? acceptedPatch(got.manifest) : null;
}

/** "Install now": downloads and restarts in one go. */
export async function installFix(): Promise<void> {
  const { fix, step } = get();
  if (!Updates.isEnabled || step !== 'idle' || fix === null) return;
  set({ step: 'downloading', result: null });
  const actionsBefore = rideActionCount();
  const stop = (result: AppUpdateState['result']) => {
    refreshRide();
    set({ step: 'idle', result, hidden: false });
  };
  try {
    if (isRideInTheWay(await mayUnknownRideBeIgnored())) return stop('afterRide');
    if (downloaded !== fix) {
      downloaded = await download();
      if (downloaded === null) {
        set({ fix: null });
        return stop('upToDate');
      }
      set({ fix: downloaded });
    }

    const ignoreUnknown = await mayUnknownRideBeIgnored();
    // Not the phone's clock: set back meanwhile, it would make the wait longer.
    const waitFrom = monotonicNowMs();
    while (isRideRequestInFlight() && monotonicNowMs() - waitFrom < REQUEST_WAIT_MS && rideActionCount() === actionsBefore) {
      await pause(250);
    }
    // The last look at the ride; nothing may stand between it and the restart.
    if (isRideInTheWay(ignoreUnknown)) return stop('afterRide');
    // A ride began and ended meanwhile: the rider is at its summary. They can press again.
    if (rideActionCount() !== actionsBefore) return stop(null);
    // No time limit on the restart itself: it could still come later, during a ride.
    setAppRestarting(true);
    set({ step: 'restarting' });
    await Updates.reloadAsync();
    await pause(RESTART_TIMEOUT_MS);
    throw new Error('not restarted');
  } catch (error) {
    note('install failed', error);
    setAppRestarting(false);
    stop('installFailed');
  }
}

export const hideFix = () => set({ hidden: true, result: null });

/** The main screens have failed: the way to a fix must be there, whatever was put off before. */
export function reportCrash(): void {
  set({ crashed: true, hidden: false });
  // The screens may have failed before the store was open.
  void watchRide().then(() => checkForFix());
}

/** First what ride there is: before the store is open nobody knows, and a ride must not be asked over. */
async function checkWhenDue(): Promise<void> {
  await watchRide();
  if (Math.abs(Date.now() - lastCheckAt) >= CHECK_GAP_MS) await checkForFix();
}

/** Called once from index.ts. Never throws and never holds the start of the app back. */
export function startAppUpdates(): void {
  if (!Updates.isEnabled || started) return;
  started = true;
  AppState.addEventListener('change', (state) => {
    if (state === 'active') void checkWhenDue();
  });
  void checkWhenDue();
}

/** Test-only: as after a restart of the app. */
export function __resetAppUpdateForTests(): void {
  set({ ...INITIAL });
  setAppRestarting(false);
  downloaded = null;
  lastCheckAt = 0;
  started = false;
  watching = false;
}
