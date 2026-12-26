/**
 * While a ride is open (also paused), being started or stopped, or not known, the maps outside
 * the ride screens are not mounted (#719): a native crash of a map ends the whole process.
 */
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { getOpenRideState } from '../services/GpsSyncManager';
import { initializeGpsStorage } from '../services/gpsEncryptedStorage';
import { isRideActionRunning, subscribeRideActions } from '../services/rideActions';

const subscribe = (changed: () => void) => {
  const unsubscribe = subscribeRideActions(changed);
  const app = AppState.addEventListener('change', changed);
  // Until the store is open the ride is unknown, and opening it is no action of a ride.
  initializeGpsStorage().then(changed, () => undefined);
  return () => {
    unsubscribe();
    app.remove();
  };
};
const holds = () => isRideActionRunning() || getOpenRideState() !== null;

export const useRideHoldsMaps = () => useSyncExternalStore(subscribe, holds, holds);
