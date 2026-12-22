/**
 * Ride session lifecycle — durable session create + GpsSyncManager tracking.
 */

import { createAppMmkv, type AppMmkvStorage } from './mmkvStorage';
import { ActivityService, type ActivitySportType } from './api';
import { initializeGpsStorage } from './gpsEncryptedStorage';
import { getGpsSessionEpoch } from './gpsOwner';
import { AppRestartingError, asRideAction, isAppRestarting } from './rideActions';
import { requireRideLocationPermissions } from './locationPermission';
import { askForRideNotification } from './rideNotificationPermission';
import { forgetOtherUnrecordedIntent } from './sessionDurability';
import {
  GpsSyncManager,
  PollingResolution,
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
    owner_user_id: options.userId,
  };
  await forgetOtherUnrecordedIntent(request);
  const activityId = await ActivityService.createSession(request);
  if (getGpsSessionEpoch() !== epoch) {
    // The account changed while the session was being created. The ride exists
    // on the server and stays queued for the account that started it; nothing
    // starts recording, and the shared manager keeps the new account.
    const storage = await initializeGpsStorage();
    if (storage) queueUnrecordedRide(storage, activityId, options.userId);
    throw new Error('Signed-in account changed before the ride started');
  }
  const manager = getRideGpsManager(options.userId);
  await manager.startTracking(activityId, PollingResolution.BALANCED);
  return activityId;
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
