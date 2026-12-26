/**
 * The one switch of every map in the app (#719, #725). Off until the rider turns it on: a map
 * shows its provider the IP address of the phone and the area looked at.
 */
import { create } from 'zustand';
import { getAppStorage } from '../bootstrap/storage';

export const MAPS_STORAGE_KEY = 'maps_enabled';

/** Only a stored "true" is a consent; anything else, also a failed read, means off. */
function readMapsOn(): boolean {
  try {
    return getAppStorage().getString(MAPS_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export const useMapsSwitch = create<{ on: boolean }>(() => ({ on: readMapsOn() }));

/** Works at once on every open screen. Touches neither the routes nor the ride layout. */
export function setMapsOn(on: boolean): void {
  useMapsSwitch.setState({ on });
  try {
    getAppStorage().set(MAPS_STORAGE_KEY, on ? 'true' : 'false');
  } catch {
    // Holds until the app is closed.
  }
}
