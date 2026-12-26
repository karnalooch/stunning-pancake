/**
 * The one switch of every map in the app (#719, #725). Off until the rider turns it on: a map
 * shows its provider the IP address of the phone and the area looked at.
 */
import { create } from 'zustand';
import { getAppStorage } from '../bootstrap/storage';
import { errorName } from '../services/appError';

export const MAPS_STORAGE_KEY = 'maps_enabled';

/** Only a stored "true" is a consent; anything else, also a failed read, means off. */
function readMapsOn(): boolean {
  try {
    return getAppStorage().getString(MAPS_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

/** `offNotSaved`: the maps are off now, but the phone may still hold the consent. */
export const useMapsSwitch = create<{ on: boolean; offNotSaved: boolean }>(() => ({ on: readMapsOn(), offNotSaved: false }));

/** Whether the next start of the app will read what was just chosen. */
function store(on: boolean): boolean {
  try {
    getAppStorage().set(MAPS_STORAGE_KEY, on ? 'true' : 'false');
    return true;
  } catch {
    // A turning on that is not stored is off again at the next start, which asks for nothing.
    if (on) return true;
  }
  try {
    const storage = getAppStorage();
    // No value means off. `false` alone does not tell a failure from a key that was not there.
    return storage.delete(MAPS_STORAGE_KEY) === true || !storage.contains(MAPS_STORAGE_KEY);
  } catch {
    return false;
  }
}

/** The tiles kept on the phone show where the rider has looked. A failure changes nothing of the switch. */
function clearTiles(): void {
  const report = (error: unknown) => console.warn('[MAPS] the tile cache was not cleared', errorName(error));
  try {
    // Loaded here: only this way asks MapLibre for anything outside a drawn map.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { OfflineManager } = require('@maplibre/maplibre-react-native') as typeof import('@maplibre/maplibre-react-native');
    OfflineManager.clearAmbientCache().catch(report);
  } catch (error) {
    report(error);
  }
}

/** Works at once on every open screen. Touches neither the routes nor the ride layout. */
export function setMapsOn(on: boolean): void {
  useMapsSwitch.setState({ on, offNotSaved: false });
  if (!store(on)) useMapsSwitch.setState({ offNotSaved: true });
  if (!on) clearTiles();
}
