/**
 * How much of a ride was not recorded, kept on this phone for the history: the
 * server knows only the recorded distance. Just a length in metres, no places.
 */
import { getGpsStorage } from './gpsEncryptedStorage';
import { getActiveGpsOwner } from './gpsOwner';
import type { GpsStorageAdapter } from './gpsSyncStorage';

const KEY = 'ride_gaps';
/** The newest rides with a gap; a ride without one takes no place. */
const MAX_RIDES = 200;

type RideGap = { activityId: number; owner: number | null; metres: number };

function load(storage: GpsStorageAdapter): RideGap[] {
  try {
    const stored = JSON.parse(storage.getString(KEY) || '[]') as unknown;
    // One damaged entry must not stop the recording that writes the next one.
    return Array.isArray(stored) ? (stored.filter((entry) => entry && typeof entry === 'object') as RideGap[]) : [];
  } catch {
    return [];
  }
}

/** The whole unrecorded length of the ride so far, so writing it twice changes nothing. */
export function saveRideGap(storage: GpsStorageAdapter, gap: RideGap): void {
  const others = load(storage).filter((entry) => entry.activityId !== gap.activityId);
  storage.set(KEY, JSON.stringify([...others, gap].slice(-MAX_RIDES)));
}

/**
 * Metres without a recording in a ride of the signed-in account; 0 when this phone
 * knows of none: also a ride from another phone or an older version.
 */
export function getRideGapM(activityId: number): number {
  try {
    const storage = getGpsStorage();
    const owner = getActiveGpsOwner();
    if (!storage || owner == null) return 0;
    const gap = load(storage).find((entry) => entry.activityId === activityId && entry.owner === owner);
    return gap && Number.isFinite(gap.metres) ? gap.metres : 0;
  } catch {
    return 0;
  }
}
