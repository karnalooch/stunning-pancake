import { useCallback, useState } from 'react';
import * as Location from 'expo-location';
import { useWhileShown } from './useWhileShown';

export type GpsQuality = 'good' | 'weak';

const READ_EVERY_MS = 5_000;
/**
 * Metres. In the owner's test ride the phone gave about 6 m outdoors and 15 to 36 m at home.
 * Between the two limits the answer stays as it was, so it does not change every moment.
 */
const GOOD_UP_TO_M = 12;
const WEAK_FROM_M = 20;

export function gpsQuality(accuracyM: number, before: GpsQuality | null): GpsQuality {
  if (accuracyM <= GOOD_UP_TO_M) return 'good';
  if (accuracyM >= WEAK_FROM_M) return 'weak';
  return before ?? 'weak';
}

/**
 * How exact the position is now: only words for the rider, recording does not use it.
 * Reads the position the phone already knows, which switches nothing on.
 */
export function useGpsQuality(shown: boolean): GpsQuality | null {
  const [quality, setQuality] = useState<GpsQuality | null>(null);
  const read = useCallback(() => {
    Location.getLastKnownPositionAsync().then(
      (position) => {
        const accuracy = position?.coords.accuracy;
        if (accuracy != null) setQuality((before) => gpsQuality(accuracy, before));
      },
      () => undefined, // location is off: the missing signal is reported anyway
    );
  }, []);
  useWhileShown(shown, READ_EVERY_MS, read);
  return quality;
}
