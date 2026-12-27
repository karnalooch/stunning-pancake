/**
 * "Keep the screen on with the map" (#719, board MAPA-JAZDA-01): the rider's choice, on until turned
 * off. It holds nothing by itself; `useKeepScreenOnWithMap` does.
 */
import { create } from 'zustand';
import { getAppStorage } from '../bootstrap/storage';

export const KEEP_SCREEN_ON_STORAGE_KEY = 'map_keep_screen_on';

/** On by default: only a stored "false" turns it off; a failed read means the default. */
function readChoice(): boolean {
  try {
    return getAppStorage().getString(KEEP_SCREEN_ON_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

export const useKeepScreenOnChoice = create<{ on: boolean }>(() => ({ on: readChoice() }));

export function setKeepScreenOn(on: boolean): void {
  useKeepScreenOnChoice.setState({ on });
  try {
    getAppStorage().set(KEEP_SCREEN_ON_STORAGE_KEY, on ? 'true' : 'false');
  } catch {
    // Holds until the app is closed.
  }
}
