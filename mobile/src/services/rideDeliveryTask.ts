/**
 * The task that WorkManager runs when a stopped ride waits and there is a network
 * (rideDeliveryWork.ts). It sends with the code of the app, so a run next to the app's own
 * sending takes the result of a request already on its way instead of sending it twice.
 *
 * With the screens of the app running, they decide who is signed in; the task only sends.
 * Android may also start the app only for this task (it was closed, the phone restarted). Then
 * the task asks the server whose the stored session is, as the app does when it starts, and
 * sends nothing without that answer.
 */
import * as TaskManager from 'expo-task-manager';
import { errorName } from './appError';
import { authTokenStorage } from './authTokenStorage';
import { loadSessionProfile, restoreSessionFromStorage, suspendSession } from './authSession';
import { runSessionRetriesNow } from '../bootstrap/sessionRetry';
import { deliverWaitingRides, holdAppStartedInBackground } from './GpsSyncManager';
import {
  captureGpsDeliveryContext,
  doScreensDecideAccount,
  getActiveGpsOwner,
  getGpsSessionEpoch,
  lockGpsOwner,
  setActiveGpsOwner,
} from './gpsOwner';
import { RIDE_DELIVERY_TASK, reportRideDeliveryRun } from './rideDeliveryWork';

type SignIn = 'signed-in' | 'nobody' | 'not-now';

/** The stored session, confirmed by the server. */
async function signInWithoutScreens(): Promise<SignIn> {
  // The screens may be reading the same tokens now: then the session is theirs.
  const epoch = await restoreSessionFromStorage(doScreensDecideAccount);
  if (epoch == null) return doScreensDecideAccount() ? 'not-now' : 'nobody';
  const overtaken = () => doScreensDecideAccount() || getGpsSessionEpoch() !== epoch;
  try {
    const user = await loadSessionProfile(epoch);
    if (overtaken()) return 'not-now';
    setActiveGpsOwner(Number(user.id));
    return 'signed-in';
  } catch (error) {
    if (overtaken()) return 'not-now';
    suspendSession();
    console.warn('[GPS] stored session not confirmed', errorName(error));
    // Only a refusal of the session removes the tokens (apiClient); then nobody can send.
    return (await authTokenStorage.getAccessToken()) ? 'not-now' : 'nobody';
  }
}

const sessionStored = async () => Boolean(await authTokenStorage.getAccessToken());

/** True when nothing waits any more that could be sent. */
async function deliver(): Promise<boolean> {
  if (doScreensDecideAccount()) {
    // Their sign-in may wait for coverage on a timer that does not run in the background.
    if (!captureGpsDeliveryContext()) await runSessionRetriesNow();
    // Not confirmed yet: whose the waiting ride is, is not known, so try again later.
    if (getActiveGpsOwner() == null) return !(await sessionStored());
    return deliverWaitingRides();
  }
  if (!captureGpsDeliveryContext()) {
    const signIn = await signInWithoutScreens();
    if (signIn !== 'signed-in') return signIn === 'nobody';
  }
  const done = await deliverWaitingRides();
  // The server refused the session while sending (apiClient removed the tokens). Without
  // the screens nobody else ends it: nothing more is sent until somebody signs in.
  if (!doScreensDecideAccount() && !(await sessionStored())) {
    lockGpsOwner();
    return true;
  }
  return done;
}

TaskManager.defineTask(RIDE_DELIVERY_TASK, async ({ data }) => {
  // Asked first: the rider may open the app while this runs, and that app was started for a
  // task all the same (#910).
  const startedWithoutScreens = !doScreensDecideAccount();
  let done = false;
  try {
    done = await deliver();
  } catch (error) {
    console.warn('[GPS] sending in the background failed', errorName(error));
  }
  const runId = (data as { runId?: unknown } | null | undefined)?.runId;
  if (typeof runId === 'string') reportRideDeliveryRun(runId, done);
  // An app started only for this task is not closed under the rider who opens it (#493), also
  // when they already have: it would never receive a position again until its process ends.
  if (startedWithoutScreens && holdAppStartedInBackground()) {
    return new Promise<void>(() => undefined);
  }
});
