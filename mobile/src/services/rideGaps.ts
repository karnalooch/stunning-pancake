/**
 * How much of a ride was not recorded, kept on this phone for the history: the
 * server knows only the recorded distance. Just the length and the time, no places.
 */
import { getGpsStorage } from './gpsEncryptedStorage';
import { getActiveGpsOwner } from './gpsOwner';
import type { GpsStorageAdapter } from './gpsSyncStorage';
import { localIdOfServerId } from './rideIds';

const KEY = 'ride_gaps';
/** The newest rides with a gap; a ride without one takes no place. */
const MAX_RIDES = 200;

type RideGap = {
  activityId: number;
  owner: number | null;
  metres: number;
  seconds?: number;
  /** Positions of it are missing, or may be, and nobody knows how long the way was (#973). */
  incomplete?: boolean;
};

function load(storage: GpsStorageAdapter): RideGap[] {
  try {
    const stored = JSON.parse(storage.getString(KEY) || '[]') as unknown;
    // One damaged entry must not stop the recording that writes the next one.
    return Array.isArray(stored) ? (stored.filter((entry) => entry && typeof entry === 'object') as RideGap[]) : [];
  } catch {
    return [];
  }
}

/** The whole unrecorded length and time of the ride so far, so writing it twice changes nothing. */
export function saveRideGap(storage: GpsStorageAdapter, gap: RideGap): void {
  const all = load(storage);
  const others = all.filter((entry) => entry.activityId !== gap.activityId);
  const incomplete = gap.incomplete || all.find((entry) => entry.activityId === gap.activityId)?.incomplete;
  storage.set(KEY, JSON.stringify([...others, incomplete ? { ...gap, incomplete } : gap].slice(-MAX_RIDES)));
}

/** Positions of the ride are missing without a way that could tell it. It stays so for good. */
export function noteRideIncomplete(storage: GpsStorageAdapter, activityId: number, owner: number | null): void {
  const known = load(storage).find((entry) => entry.activityId === activityId);
  if (known?.incomplete) return;
  saveRideGap(storage, { ...(known ?? { activityId, owner, metres: 0, seconds: 0 }), incomplete: true });
}

/**
 * What was not recorded in a ride of the signed-in account; 0 metres when this phone
 * knows of nothing: also a ride from another phone or an older version. Without
 * `seconds` the time is not known.
 */
export function getRideGap(activityId: number): { metres: number; seconds?: number } {
  try {
    const storage = getGpsStorage();
    const owner = getActiveGpsOwner();
    if (!storage || owner == null) return { metres: 0 };
    // A ride recorded before the server numbered it keeps its gap under the number of the phone (#788).
    const localId = localIdOfServerId(storage, activityId);
    const gap = load(storage).find(
      (entry) => (entry.activityId === activityId || entry.activityId === localId) && entry.owner === owner,
    );
    if (!gap || !Number.isFinite(gap.metres)) return { metres: 0 };
    return { metres: gap.metres, seconds: Number.isFinite(gap.seconds) && gap.seconds! >= 0 ? gap.seconds : undefined };
  } catch {
    return { metres: 0 };
  }
}

export const getRideGapM = (activityId: number): number => getRideGap(activityId).metres;
