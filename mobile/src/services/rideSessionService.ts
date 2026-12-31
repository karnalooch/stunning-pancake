/**
 * Ride session lifecycle — durable session create + GpsSyncManager tracking.
 */

import { createAppMmkv, type AppMmkvStorage } from './mmkvStorage';
import { ActivityService, type ActivitySportType } from './api';
import { initializeGpsStorage } from './gpsEncryptedStorage';
import { getGpsSessionEpoch } from './gpsOwner';
import { AppRestartingError, asRideAction, isAppRestarting, LocalRideNotSavedError } from './rideActions';
import { requireRideLocationPermissions } from './locationPermission';
import { askForRideNotification } from './rideNotificationPermission';
import { dropStartIntent, forgetOtherUnrecordedIntent, sameRideStart } from './sessionDurability';
import { isTemporaryNetworkError } from './appError';
import { isActiveGpsOwner } from './gpsOwner';
import { forgetUnstartedLocalRide, isLocalRideId, registerLocalRide } from './rideIds';
import { createClientBatchId, type SessionStart, type PendingSessionPayload } from './gpsSyncStorage';
import {
  GpsSyncManager,
  PollingResolution,
  assertRideStartAllowed,
  discardUnstartedLocalRide,
  queueUnrecordedRide,
  restoreRideTrackingAfterRelaunch,
} from './GpsSyncManager';

const DEVICE_ID_KEY = 'gps_device_id';

let _gpsManager: GpsSyncManager | null = null;

function appStorage(): AppMmkvStorage | null {
  try {
    return createAppMmkv();
  } catch {
    return null;
  }
}

export function getOrCreateDeviceId(): string {
  const store = appStorage();
  const existing = store?.getString(DEVICE_ID_KEY);
  if (existing) return existing;
  const id = `4velo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  store?.set(DEVICE_ID_KEY, id);
  return id;
}

export function getRideGpsManager(userId: number | null): GpsSyncManager {
  if (!_gpsManager) {
    _gpsManager = new GpsSyncManager(getOrCreateDeviceId(), userId);
  } else if (userId != null) {
    _gpsManager.setUserId(userId);
  }
  return _gpsManager;
}

interface StartRideOptions {
  type?: ActivitySportType;
  event_id?: number;
  userId: number | null;
}

export async function startRideSession(options: StartRideOptions): Promise<number> {
  // A screen reader can reach START under the restart screen. Nothing of a ride exists yet.
  if (isAppRestarting()) throw new AppRestartingError();
  return asRideAction(() => startRide(options));
}

async function startRide(options: StartRideOptions): Promise<number> {
  const epoch = getGpsSessionEpoch();
  const sameAccount = () => {
    if (getGpsSessionEpoch() !== epoch) {
      throw new Error('Signed-in account changed before the ride started');
    }
  };
  // Before anything is created: a refusal must not leave an empty ride behind.
  await requireRideLocationPermissions(sameAccount);
  await askForRideNotification();
  sameAccount();
  const request = {
    type: options.type ?? 'BIKE',
    start_time: new Date().toISOString(),
    event_id: options.event_id,
    // Stored with the ride before the first request, and the same in each one after it (#806).
    client_request_id: createClientBatchId(),
    owner_user_id: options.userId,
  };
  const storage = await initializeGpsStorage();
  if (!storage) throw new Error('Durable encrypted GPS storage unavailable');
  sameAccount();
  assertRideStartAllowed(storage);
  await forgetOtherUnrecordedIntent(request);
  let receivedSession = false;
  try {
    return await ActivityService.createSession(request, {
      preflight: (store) => {
        sameAccount();
        assertRideStartAllowed(store);
      },
      received: () => { receivedSession = true; },
      startTracking: (id, intent) => startRideTracking(options, id, epoch, intent),
    });
  } catch (error) {
    if (receivedSession) throw error;
    const local = await startWithoutNetwork(options, request, error, epoch);
    if (local == null) {
      if (getGpsSessionEpoch() !== epoch) throw new Error('Signed-in account changed before the ride started');
      throw error;
    }
    await startRideTracking(options, local, epoch);
    return local;
  }
}

async function startRideTracking(options: StartRideOptions, activityId: number, epoch: number, intent?: PendingSessionPayload): Promise<void> {
  if (getGpsSessionEpoch() !== epoch) {
    // A ride of the phone has nothing on the server yet and nothing recorded: nothing to queue.
    if (isLocalRideId(activityId)) throw new Error('Signed-in account changed before the ride started');
    // The account changed while the session was being created. The ride exists
    // on the server and stays queued for the account that started it; nothing
    // starts recording, and the shared manager keeps the new account.
    const storage = await initializeGpsStorage();
    if (storage) queueUnrecordedRide(storage, activityId, options.userId);
    throw new Error('Signed-in account changed before the ride started');
  }
  const manager = getRideGpsManager(options.userId);
  try {
    if (intent) await manager.startTracking(activityId, PollingResolution.BALANCED, intent);
    else await manager.startTracking(activityId, PollingResolution.BALANCED);
  } catch (error) {
    // A ride of the phone that did not start leaves no row that counts as waiting for a number.
    if (isLocalRideId(activityId)) {
      try {
        const storage = await initializeGpsStorage();
        if (storage) discardUnstartedLocalRide(storage, activityId);
      } catch {
        // The error of the start stays the one the rider sees; the sweep at launch cleans up.
      }
    }
    throw error;
  }
}

/**
 * The server cannot be asked (no network, a wait, an outage): the ride starts on the phone, under a
 * negative number of its own, and the server numbers it when it can (#796). Only for the account
 * that was signed in and confirmed before: its credentials are the phone's, the server's answer
 * to the same request is the same ride. A refusal of the server is a refusal, never a local ride.
 */
async function startWithoutNetwork(
  options: StartRideOptions,
  request: SessionStart,
  error: unknown,
  epoch: number,
): Promise<number | null> {
  const owner = options.userId;
  if (!isTemporaryNetworkError(error) || owner == null || !isActiveGpsOwner(owner)) return null;
  if (getGpsSessionEpoch() !== epoch) return null;
  const storage = await initializeGpsStorage();
  if (!storage) return null;
  // The same ride as a START that did not end keeps its start time and id: the server may have made it.
  // One of an older version has no id, and gets none now.
  const { start_time: startTime, client_request_id } =
    (await sameRideStart({ ...request, owner_user_id: owner })) ?? request;
  if (getGpsSessionEpoch() !== epoch) return null;
  assertRideStartAllowed(storage);
  const id = registerLocalRide(storage, {
    owner,
    type: request.type,
    start_time: startTime,
    event_id: request.event_id,
    client_request_id,
  });
  // Not "needs the internet": the phone could not keep the ride.
  if (id == null) throw new LocalRideNotSavedError();
  await dropStartIntent(owner, startTime);
  // The account changed while the intent was dropped: no ride, no row left behind.
  if (getGpsSessionEpoch() !== epoch) {
    forgetUnstartedLocalRide(storage, id);
    return null;
  }
  return id;
}

export async function pauseRideSession(userId: number | null): Promise<boolean> {
  return asRideAction(() => getRideGpsManager(userId).pauseTracking());
}

export async function resumeRideSession(userId: number | null): Promise<boolean> {
  return asRideAction(() => getRideGpsManager(userId).resumeTracking());
}

export async function stopRideSession(
  userId: number | null,
): ReturnType<GpsSyncManager['stopTracking']> {
  return asRideAction(() => getRideGpsManager(userId).stopTracking());
}

/** After app relaunch — restore ACTIVE or PAUSED truth without changing activity identity. */
export async function restoreRideSessionIfNeeded(
  userId: number | null,
): Promise<'active' | 'paused' | null> {
  const manager = getRideGpsManager(userId);
  const restored = await restoreRideTrackingAfterRelaunch(userId);
  if (restored) manager.startStatsUpdates();
  return restored;
}

export { createSessionWithDurability } from './sessionDurability';
