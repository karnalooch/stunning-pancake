/**
 * What of the phone's location a ride needs: the permissions while using the app and "always"
 * (the recording goes on with the screen off), and the location of the phone switched on.
 */

import * as Location from 'expo-location';

/** The rider refused or switched it off; the screen turns `missing` into what to do and where. */
export class LocationPermissionError extends Error {
  constructor(readonly missing: 'foreground' | 'background' | 'services') {
    super(
      {
        foreground: 'Foreground location permission not granted',
        background: 'Background location permission not granted',
        services: 'Location is switched off on the phone',
      }[missing],
    );
    this.name = 'LocationPermissionError';
  }
}

/**
 * Is the location of the whole phone switched off? expo-location then takes the request for
 * positions without an error and never asks the phone again, also after it is switched on (#911).
 * A phone that does not answer does not stop a ride.
 */
export async function isLocationSwitchedOff(): Promise<boolean> {
  try {
    return (await Location.hasServicesEnabledAsync()) === false;
  } catch {
    return false;
  }
}

/** Only an approximate place is allowed: recording takes no such position. */
export async function isLocationApproximate(): Promise<boolean> {
  try {
    const { status, android, ios } = await Location.getForegroundPermissionsAsync();
    return status === 'granted' && (android?.accuracy === 'coarse' || ios?.accuracy === 'reduced');
  } catch {
    return false;
  }
}

/** `between` runs after each answer: the phone's question can wait for minutes. */
export async function requireRideLocationPermissions(between: () => void): Promise<void> {
  const { status: foreground } = await Location.requestForegroundPermissionsAsync();
  between();
  if (foreground !== 'granted') throw new LocationPermissionError('foreground');
  const { status: background } = await Location.requestBackgroundPermissionsAsync();
  between();
  if (background !== 'granted') throw new LocationPermissionError('background');
  // Last: the rider may switch it off while the phone asks.
  const off = await isLocationSwitchedOff();
  between();
  if (off) throw new LocationPermissionError('services');
}
