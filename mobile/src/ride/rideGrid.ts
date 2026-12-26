/** Whether the ride screen draws the configurable grid (#719) or its four fixed fields. */
import { useCallback, useState } from 'react';
import { create } from 'zustand';
import { getAppStorage } from '../bootstrap/storage';
import { crashCode, errorName } from '../services/appError';
import { RIDE_GRID_ENABLED } from './rideViews';
import { useSimpleRide } from './simpleRide';

/** The ride in which the grid failed keeps the fixed fields until its end, also after a restart. */
export const GRID_FAILED_STORAGE_KEY = 'ride_grid_failed_ride';

/** Outlives the screen, and works also when the phone cannot store the number of the ride. */
const useFailedRide = create<{ rideId: string | null }>(() => ({ rideId: null }));

function storedFailedRide(): string | undefined {
  try {
    return RIDE_GRID_ENABLED ? getAppStorage().getString(GRID_FAILED_STORAGE_KEY) : undefined;
  } catch {
    return undefined;
  }
}

/** Without the number of the ride a failure could not be remembered, so there is no grid either. */
export function useRideGrid(rideId: string | null) {
  const failedRide = useFailedRide((state) => state.rideId);
  const [failedBefore] = useState(storedFailedRide);
  const simple = useSimpleRide((state) => state.on);
  const fail = useCallback(
    (error: unknown) => {
      console.warn(`[RIDE] grid off ${crashCode(error)}`, errorName(error));
      useFailedRide.setState({ rideId });
      try {
        getAppStorage().set(GRID_FAILED_STORAGE_KEY, rideId ?? '');
      } catch {
        // The fixed fields are back already; only a restart may try the grid again.
      }
    },
    [rideId],
  );
  const failed = failedRide === rideId || failedBefore === rideId;
  return { on: RIDE_GRID_ENABLED && rideId !== null && !failed && !simple, fail };
}
