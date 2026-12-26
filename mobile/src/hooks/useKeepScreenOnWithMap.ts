import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useKeepScreenOnChoice } from '../map/keepScreenOn';
import { useMapsSwitch } from '../map/mapsSwitch';
import { RIDE_GRID_ENABLED, RIDE_MAP_ENABLED } from '../ride/rideViews';
import { errorName } from '../services/appError';

const TAG = 'ride-map';

const subscribe = (changed: () => void) => {
  const change = AppState.addEventListener('change', changed);
  return () => change.remove();
};
const inFront = () => AppState.currentState !== 'background';

/** Never throws: a screen that goes dark is no reason to take the ride screen down. */
function ask(what: 'keep' | 'release', call: (tag: string) => Promise<void>): void {
  const report = (error: unknown) => console.warn(`[RIDE] screen ${what} failed`, errorName(error));
  try {
    call(TAG).catch(report);
  } catch (error) {
    report(error);
  }
}

export interface MapOnRideScreen {
  recording: boolean;
  paused: boolean;
  /** STOP was pressed and has no result yet. */
  stopping: boolean;
  /** The rider sees the map now: its screen of the grid, on the ride screen, drawn without a failure. */
  mapVisible: boolean;
}

/**
 * The screen does not sleep while the rider rides and sees the map (#719). Everywhere else it sleeps
 * as usual: on pause, on a screen with numbers, outside the app, during STOP and after a failure of
 * the map (the caller then says `mapVisible: false` or unmounts).
 */
export function useKeepScreenOnWithMap({ recording, paused, stopping, mapVisible }: MapOnRideScreen): void {
  const chosen = useKeepScreenOnChoice((s) => s.on);
  const mapsOn = useMapsSwitch((s) => s.on);
  const front = useSyncExternalStore(subscribe, inFront, inFront);
  const hold =
    RIDE_GRID_ENABLED && RIDE_MAP_ENABLED && chosen && mapsOn && front && recording && !paused && !stopping && mapVisible;

  useEffect(() => {
    if (!hold) return undefined;
    ask('keep', activateKeepAwakeAsync);
    // Asked even if keeping it failed; the phone runs both in the order they were asked.
    return () => ask('release', deactivateKeepAwake);
  }, [hold]);
}
