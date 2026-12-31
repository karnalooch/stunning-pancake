import { useSyncExternalStore } from 'react';
import { getActiveGpsOwner, subscribeActiveGpsOwner } from '../services/gpsOwner';

/** The signed-in account, for a screen that shows what belongs to it; null when it is not known. */
export function useAccount(): number | null {
  return useSyncExternalStore(subscribeActiveGpsOwner, getActiveGpsOwner);
}
