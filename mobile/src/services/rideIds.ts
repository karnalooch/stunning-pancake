/**
 * A ride that has no number from the server yet (#788).
 *
 * Its number on the phone is negative and local: every record of the ride (points, queue, state)
 * keeps it until the ride ends. The server's number is asked for only where something leaves the
 * phone, and the question is the same each time: the stored request to create the session, which
 * the server answers with the same ride for the same `start_time`. So a lost answer, a restart of
 * the app or two senders at once never make a second ride.
 */
import { API_PATHS_FULL } from '@4velo/api-client';
import { api } from './apiClient';
import type { GpsStorageAdapter } from './gpsSyncStorage';

const KEY = 'ride_server_ids';

export interface LocalRide {
  owner: number | null;
  type: string;
  start_time: string;
  event_id?: number;
  /** Known after the server created the session. */
  serverId?: number;
  attempts: number;
}

type Table = Record<string, LocalRide>;

export const isLocalRideId = (id: number | null | undefined): id is number => id != null && id < 0;

function load(storage: GpsStorageAdapter): Table {
  try {
    const parsed = JSON.parse(storage.getString(KEY) ?? '{}') as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Table) : {};
  } catch {
    return {};
  }
}

function save(storage: GpsStorageAdapter, table: Table): void {
  storage.set(KEY, JSON.stringify(table));
}

/** A new local number and the request that creates the ride on the server when there is a network. */
export function registerLocalRide(
  storage: GpsStorageAdapter,
  request: Omit<LocalRide, 'serverId' | 'attempts'>,
  now: number = Date.now(),
): number {
  const table = load(storage);
  let id = -Math.floor(now / 1000);
  while (table[String(id)]) id -= 1;
  table[String(id)] = { ...request, attempts: 0 };
  save(storage, table);
  return id;
}

export function localRideOf(storage: GpsStorageAdapter, id: number): LocalRide | undefined {
  return load(storage)[String(id)];
}

/** The server's number when it is known, without asking. A number from the server is its own. */
export function knownServerId(storage: GpsStorageAdapter, id: number): number | undefined {
  return isLocalRideId(id) ? load(storage)[String(id)]?.serverId : id;
}

/** The local number of a ride the server numbered; the rider's screens know only the server's. */
export function localIdOfServerId(storage: GpsStorageAdapter, serverId: number): number | undefined {
  const found = Object.entries(load(storage)).find(([, ride]) => ride.serverId === serverId);
  return found ? Number(found[0]) : undefined;
}

/** Only the ride of the account that signs requests may be created by it. */
const creating = new Map<number, Promise<number | null>>();

/**
 * The server's number of the ride, created on the way when it does not exist yet. Null when it
 * cannot be had now (no network, another account's ride): the caller keeps what it holds.
 */
export function ensureServerId(
  storage: GpsStorageAdapter,
  id: number,
  owner: number | null,
): Promise<number | null> {
  if (!isLocalRideId(id)) return Promise.resolve(id);
  const ride = load(storage)[String(id)];
  if (!ride) return Promise.resolve(null);
  if (ride.serverId != null) return Promise.resolve(ride.serverId);
  if (ride.owner !== owner) return Promise.resolve(null);
  const running = creating.get(id);
  if (running) return running;
  const run = (async () => {
    try {
      const body: Record<string, unknown> = { type: ride.type, start_time: ride.start_time };
      if (ride.event_id != null) body.event_id = ride.event_id;
      const res = await api.post<{ id: number }>(API_PATHS_FULL.activitiesSessions, body);
      const serverId = res.data?.id;
      if (!serverId) throw new Error('Session create returned no id');
      // The table may have been rewritten while the request was on its way: set only this one.
      const table = load(storage);
      if (table[String(id)]) {
        table[String(id)] = { ...table[String(id)]!, serverId };
        save(storage, table);
      }
      return serverId;
    } catch {
      const table = load(storage);
      if (table[String(id)]) {
        table[String(id)] = { ...table[String(id)]!, attempts: table[String(id)]!.attempts + 1 };
        save(storage, table);
      }
      return null;
    } finally {
      creating.delete(id);
    }
  })();
  creating.set(id, run);
  return run;
}
