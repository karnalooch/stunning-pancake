/**
 * "Simple ride screen" (#719): the four fixed fields instead of the rider's grid. The layout stays
 * saved. Temporary: it goes once a fix can be taken back over the air and testers ride without a
 * failure of the grid.
 */
import { create } from 'zustand';
import { getAppStorage } from '../bootstrap/storage';

export const SIMPLE_RIDE_STORAGE_KEY = 'simple_ride_screen';

/** Only a stored "true" turns it on; anything else, also a failed read, means the grid. */
function readSimpleRide(): boolean {
  try {
    return getAppStorage().getString(SIMPLE_RIDE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export const useSimpleRide = create<{ on: boolean }>(() => ({ on: readSimpleRide() }));

/** Works at once on the ride screen. Touches neither the ride nor the saved layout. */
export function setSimpleRide(on: boolean): void {
  useSimpleRide.setState({ on });
  try {
    getAppStorage().set(SIMPLE_RIDE_STORAGE_KEY, on ? 'true' : 'false');
  } catch {
    // Holds until the app is closed.
  }
}
