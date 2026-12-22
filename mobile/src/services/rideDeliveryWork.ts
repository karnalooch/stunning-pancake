/**
 * Android's WorkManager sends a stopped ride that waits for the server, once there is a network:
 * also with the screen off, after the app was closed and after a restart of the phone. It runs
 * the JS task of rideDeliveryTask.ts, which sends with the same code as the app. The ride never
 * leaves the store of the app for it. Without the native module (iOS, an older build) the app
 * sends as before, while it is open.
 */
import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';
import { errorName } from './appError';

export const RIDE_DELIVERY_TASK = '4velo-ride-delivery';

type RideDeliveryModule = {
  schedule(taskName: string): Promise<boolean>;
  cancel(taskName: string): Promise<void>;
  finished(runId: string, done: boolean): void;
};

function native(): RideDeliveryModule | null {
  if (Platform.OS !== 'android') return null;
  try {
    return requireOptionalNativeModule<RideDeliveryModule>('RideDelivery');
  } catch {
    return null;
  }
}

/** Something waits for the server. Already planned work stays as it is. Never throws. */
export function scheduleRideDelivery(): void {
  native()
    ?.schedule(RIDE_DELIVERY_TASK)
    .catch((error: unknown) => console.warn('[GPS] sending later not planned', errorName(error)));
}

/** Nothing waits any more. Never throws. */
export function cancelRideDelivery(): void {
  native()
    ?.cancel(RIDE_DELIVERY_TASK)
    .catch((error: unknown) => console.warn('[GPS] planned sending not cancelled', errorName(error)));
}

/** The answer of one run: true when nothing waits any more that could be sent. */
export function reportRideDeliveryRun(runId: string, done: boolean): void {
  try {
    native()?.finished(runId, done);
  } catch {
    // WorkManager then tries again later.
  }
}
