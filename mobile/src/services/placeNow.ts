import * as Location from 'expo-location';
import { isLocationSwitchedOff } from './locationPermission';

/** Less exact, a zone set around the place could leave the home outside. */
const WORST_ACCURACY_M = 100;
const LONGEST_WAIT_MS = 20_000;

export type PlaceProblem = 'noPermission' | 'off' | 'unsure';
export type Place = { longitude: number; latitude: number };

/** Where the phone is now, asked once and kept nowhere. */
export async function placeNow(): Promise<Place | PlaceProblem> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return 'noPermission';
    if (await isLocationSwitchedOff()) return 'off';
    // Indoors the phone may look for the place without end.
    const tooLong = new Promise<null>((done) => {
      timer = setTimeout(() => done(null), LONGEST_WAIT_MS);
    });
    const asked = Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    const found = await Promise.race([asked, tooLong]);
    if (!found || found.coords.accuracy == null || found.coords.accuracy > WORST_ACCURACY_M) return 'unsure';
    return { longitude: found.coords.longitude, latitude: found.coords.latitude };
  } catch {
    return 'unsure';
  } finally {
    clearTimeout(timer);
  }
}
