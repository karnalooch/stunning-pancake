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
  /** With these `incomplete` is not for good: it goes when each of them is proven not to be missing. */
  doubts?: Doubt[];
};

/** A delivery of positions that JS did not record, and Android did not know yet whether it keeps it. */
export type Doubt = {
  /** The stretch of the ride, as `legOfState`. */
  leg: number;
  n: number;
  /** When it came: by the clock of the phone's boot, and by the phone clock. */
  cameMs?: number;
  cameWallMs?: number;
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
  const { incomplete, doubts } = (gap.incomplete ? gap : all.find((entry) => entry.activityId === gap.activityId)) ?? {};
  storage.set(KEY, JSON.stringify([...others, incomplete ? { ...gap, incomplete, doubts } : gap].slice(-MAX_RIDES)));
}

const entryOf = (storage: GpsStorageAdapter, activityId: number, owner: number | null): RideGap =>
  load(storage).find((entry) => entry.activityId === activityId) ?? { activityId, owner, metres: 0, seconds: 0 };

/** Positions of the ride are missing without a way that could tell it. It stays so for good. */
export function noteRideIncomplete(storage: GpsStorageAdapter, activityId: number, owner: number | null): void {
  const known = entryOf(storage, activityId, owner);
  if (known.incomplete && !known.doubts) return;
  saveRideGap(storage, { ...known, incomplete: true, doubts: undefined });
}

/** This delivery may be missing in the ride: it is incomplete until `settleRideDoubts` proves otherwise. */
export function noteRideDoubt(storage: GpsStorageAdapter, activityId: number, owner: number | null, doubt: Doubt): void {
  const known = entryOf(storage, activityId, owner);
  if (known.incomplete && !known.doubts) return;
  saveRideGap(storage, { ...known, incomplete: true, doubts: [...(known.doubts ?? []), doubt] });
}

export const hasRideDoubt = (storage: GpsStorageAdapter, isIt: (doubt: Doubt, ride: RideGap) => boolean): boolean =>
  load(storage).some((entry) => entry.doubts?.some((doubt) => isIt(doubt, entry)));

/** These are proven not to be missing. A ride that is incomplete for good stays so. */
export function settleRideDoubts(
  storage: GpsStorageAdapter,
  isSettled: (doubt: Doubt, ride: RideGap) => boolean,
): 'settled' | 'refused' {
  try {
    const raw = storage.getString(KEY);
    if (raw == null) return 'settled';
    const all: RideGap[] = JSON.parse(raw);
    if (!Array.isArray(all)) return 'refused';
    if (!all.some((entry) => entry.doubts?.some((doubt) => isSettled(doubt, entry)))) return 'settled';
    const left = all.flatMap((entry): RideGap[] => {
      if (!entry.doubts) return [entry];
      const doubts = entry.doubts.filter((doubt) => !isSettled(doubt, entry));
      if (doubts.length === entry.doubts.length) return [entry];
      if (doubts.length > 0) return [{ ...entry, doubts }];
      const { doubts: _none, incomplete: _no, ...gap } = entry;
      return gap.metres || gap.seconds ? [gap] : [];
    });
    storage.set(KEY, JSON.stringify(left));
    return 'settled';
  } catch (error) {
    // The ride stays incomplete, which may only be too much.
    console.warn('[GPS] doubt about positions not settled', error instanceof Error ? error.name : 'error');
    return 'refused';
  }
}

/**
 * What was not recorded in a ride of the signed-in account; 0 metres when this phone
 * knows of nothing: also a ride from another phone or an older version. Without
 * `seconds` the time is not known. `incomplete`: positions are missing, or may be, and
 * nobody knows how long the way was.
 */
export function getRideGap(activityId: number): { metres: number; seconds?: number; incomplete?: true } {
  try {
    const storage = getGpsStorage();
    const owner = getActiveGpsOwner();
    if (!storage || owner == null) return { metres: 0 };
    // A ride recorded before the server numbered it keeps its gap under the number of the phone (#788).
    const localId = localIdOfServerId(storage, activityId);
    const entries = load(storage).filter(
      (entry) => (entry.activityId === activityId || entry.activityId === localId) && entry.owner === owner,
    );
    const gap = entries[0];
    // It may have been noted under the other number of the ride.
    const mark = entries.some((entry) => entry.incomplete) ? { incomplete: true as const } : {};
    if (!gap || !Number.isFinite(gap.metres)) return { metres: 0, ...mark };
    const seconds = Number.isFinite(gap.seconds) && gap.seconds! >= 0 ? gap.seconds : undefined;
    return { metres: gap.metres, seconds, ...mark };
  } catch {
    return { metres: 0 };
  }
}

export const getRideGapM = (activityId: number): number => getRideGap(activityId).metres;
