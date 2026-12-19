/**
 * Location permissions a ride needs: while using the app, and "always" (the
 * recording goes on with the screen off).
 */

import * as Location from 'expo-location';

/** The rider refused; the screen turns `missing` into what to choose and where. */
export class LocationPermissionError extends Error {
  constructor(readonly missing: 'foreground' | 'background') {
    super(
      missing === 'foreground'
        ? 'Foreground location permission not granted'
        : 'Background location permission not granted',
    );
    this.name = 'LocationPermissionError';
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
}
