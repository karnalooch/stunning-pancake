/**
 * The stopped rides of one account that the server does not have whole, for the history. Only
 * reads the store of the rides. Only entries with a verified owner and ride can be shown here.
 */
import type { ActivityItem } from './api';
import { getGpsStorage } from './gpsEncryptedStorage';
import {
  GPS_STORAGE_KEYS,
  type GpsPoint,
  type GpsStorageAdapter,
  type OutboxEntry,
  loadTrackingState,
  peekPendingFinalizations,
} from './gpsSyncStorage';
import { localRideOf } from './rideIds';

export interface WaitingRide {
  /** The ride number on the phone, negative until the local ride is mapped to a server ID. */
  id: number;
  /** The number the server gave it, when it is known. */
  serverId?: number;
  type?: string;
  /** The STOP, or the last recorded moment when it is not known. */
  endMs?: number;
  distanceM?: number;
  seconds?: number;
}

const isRideId = (id: number | null | undefined): id is number =>
  id != null && id !== 0 && Number.isSafeInteger(id);

/** Use raw entries so a partially unreadable batch cannot pass the ownership check. */
function readList<T>(storage: GpsStorageAdapter, key: string): Array<T | null> {
  const raw = storage.getString(key);
  try {
    const data: unknown = JSON.parse(raw ?? '[]');
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

/** Null: the store cannot be read now, which is not the same as no rides. */
export function listWaitingRides(owner: number): WaitingRide[] | null {
  const storage = getGpsStorage();
  if (!storage) return null;
  if (!Number.isSafeInteger(owner) || owner <= 0) return [];
  const state = loadTrackingState(storage);
  const current = state?.isTracking || state?.isPaused ? state.activityId : undefined;

  /** The last recorded moment of each ride with points still to send. */
  const lastMs = new Map<number, number | undefined>();
  const note = (point: GpsPoint | null) => {
    if (point?.user_id !== owner || !isRideId(point.activity_id) || point.activity_id === current) return;
    const ms = point.timestamp * 1000;
    const previous = lastMs.get(point.activity_id);
    const validTime = Number.isFinite(point.timestamp) && Math.abs(ms) <= 8.64e15;
    lastMs.set(point.activity_id, validTime ? Math.max(previous ?? ms, ms) : previous);
  };
  for (const point of readList<GpsPoint>(storage, GPS_STORAGE_KEYS.BUFFER)) note(point);
  for (const chunk of readList<GpsPoint[]>(storage, GPS_STORAGE_KEYS.BUFFER_OVERFLOW)) {
    if (Array.isArray(chunk)) for (const point of chunk) note(point);
  }
  for (const batch of readList<OutboxEntry>(storage, GPS_STORAGE_KEYS.OUTBOX)) {
    if (!Array.isArray(batch?.points) || batch.state === 'acked' || batch.incomplete) continue;
    const id = batch.points[0]?.activity_id;
    if (!isRideId(id) || (batch.activity_id != null && batch.activity_id !== id) ||
        (batch.owner_user_id != null && batch.owner_user_id !== owner)) continue;
    // A legacy envelope can describe only its first point, even when it contains other rides.
    if (!batch.points.every((point) => point?.user_id === owner && point.activity_id === id)) continue;
    for (const point of batch.points) note(point);
  }
  const ends = new Map(
    peekPendingFinalizations(storage)
      .filter((e) => e.owner_user_id === owner && isRideId(e.activity_id))
      .map((e) => [e.activity_id, e] as const),
  );

  const rides: WaitingRide[] = [];
  for (const id of new Set([...lastMs.keys(), ...ends.keys()])) {
    const end = ends.get(id);
    const local = id < 0 ? localRideOf(storage, id) : undefined;
    if (local && local.owner !== owner) continue;
    const serverId = id > 0 ? id : local?.serverId;
    rides.push({
      id,
      serverId: isRideId(serverId) && serverId > 0 ? serverId : undefined,
      type: local?.type,
      endMs: end?.end_time ? Date.parse(end.end_time) : lastMs.get(id),
      distanceM: end?.distance_m,
      seconds: end?.ride_seconds,
    });
  }
  return rides.sort((a, b) => (b.endMs ?? 0) - (a.endMs ?? 0));
}

/** Suppress only the server row whose identity the phone has confirmed. */
export function withoutWaiting(items: ActivityItem[], waiting: WaitingRide[]): ActivityItem[] {
  const ids = new Set(waiting.flatMap((ride) => ride.serverId ?? []));
  return items.filter((item) => !ids.has(item.id));
}
