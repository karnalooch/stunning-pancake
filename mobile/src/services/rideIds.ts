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
import { firebaseCapture } from './FirebaseService';
import { getAppBuild } from './appBuild';
import { captureGpsDeliveryContext, isGpsDeliveryContextCurrent } from './gpsOwner';
import { rideRequest } from './rideRequests';
import { noteServerWait } from './serverWait';
import {
  loadBuffer,
  loadOutbox,
  loadPendingFinalization,
  loadTrackingState,
  type GpsStorageAdapter,
} from './gpsSyncStorage';

const KEY = 'ride_server_ids';
/** What could not be read is kept here, once, before anything is written over it. */
const DAMAGED_KEY = 'ride_server_ids_unreadable';
/** Rides the server has finished and the phone has no use of any more; the newest are kept. */
const MAX_FINISHED_RIDES = 200;
/** A refusal that will not change by asking again at once. */
const REFUSED_RETRY_MS = 60 * 60_000;
/** After this many refusals the phone asks rarely, but never stops: the server may be fixed. */
const MAX_REFUSALS = 5;
const REFUSED_SLOW_RETRY_MS = 24 * 60 * 60_000;
/** A wait longer than this was set by a clock that has gone back; it is not a wait. */
const REFUSED_MAX_WAIT_MS = 25 * 60 * 60_000;

export interface LocalRide {
  owner: number;
  type: string;
  start_time: string;
  event_id?: number;
  /** Known after the server created the session. */
  serverId?: number;
  attempts: number;
  /** The server answered no to the request itself (not a network or a wait). */
  refused?: { status: number; count: number; nextTryAt: number; appVersion?: string };
  /** The server finished the ride; its row may go when there are too many. */
  finished?: boolean;
}

type Table = Record<string, LocalRide>;

export const isLocalRideId = (id: number | null | undefined): id is number => id != null && id < 0;

/** The table cannot be read: it is never replaced by an empty one. */
export class RideTableUnreadable extends Error {
  constructor(readonly raw: string) {
    super('The table of local rides cannot be read');
  }
}

function load(storage: GpsStorageAdapter): Table {
  const raw = storage.getString(KEY);
  if (raw == null || raw === '') return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = undefined;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new RideTableUnreadable(raw);
  }
  return parsed as Table;
}

/** Copies of a damaged table that are kept; the first ones stay, none is overwritten. */
const MAX_DAMAGED_COPIES = 3;

/**
 * What could not be read is kept for a look, only just before a new table is written over it
 * (a read alone writes nothing), never twice with the same content and at most three times.
 */
function keepUnreadable(storage: GpsStorageAdapter, raw: string): void {
  const keys = damagedKeys();
  if (keys.some((key) => storage.getString(key) === raw)) return;
  const free = keys.find((key) => storage.getString(key) == null);
  if (free) storage.set(free, raw);
  // The report says only that the copies are full: the table holds an account number and times.
  else firebaseCapture(new Error('No free place for a copy of the damaged ride table'), 'LOCAL_RIDE_TABLE_COPIES_FULL');
}

const damagedKeys = () =>
  Array.from({ length: MAX_DAMAGED_COPIES }, (_, i) => (i === 0 ? DAMAGED_KEY : `${DAMAGED_KEY}_${i}`));

/** The copies hold an account number and times: they go with the account's data (sign-out). */
export function discardUnreadableRideCopies(storage: GpsStorageAdapter): void {
  for (const key of damagedKeys()) {
    try {
      storage.delete(key);
    } catch {
      // Nothing more can be done here.
    }
  }
}

/** A ride of the phone that exists: it has a recording state, points or a recorded end. */
function rideExists(storage: GpsStorageAdapter, id: number): boolean {
  try {
    if (loadTrackingState(storage)?.activityId === id) return true;
    if (loadBuffer(storage).some((p) => p.activity_id === id)) return true;
    if (loadOutbox(storage).some((e) => (e.activity_id ?? e.points[0]?.activity_id) === id)) return true;
    return loadPendingFinalization(storage, id) != null;
  } catch {
    return true;
  }
}

/** Rides of this account that were started without a number and have not got one yet. */
export function rideNumbersWaiting(storage: GpsStorageAdapter, owner: number | null): number {
  if (owner == null) return 0;
  return Object.entries(tryLoad(storage)).filter(
    ([id, ride]) => ride.owner === owner && ride.serverId == null && !ride.finished && rideExists(storage, Number(id)),
  ).length;
}

/** The row of a ride that never began (the process died, the account changed, GPS did not start). */
export function forgetUnstartedLocalRide(storage: GpsStorageAdapter, id: number): void {
  if (!isLocalRideId(id) || rideExists(storage, id)) return;
  try {
    const table = load(storage);
    if (!table[String(id)]) return;
    delete table[String(id)];
    save(storage, table);
  } catch {
    // Unreadable: nothing is written over it.
  }
}

const tryLoad = (storage: GpsStorageAdapter): Table => {
  try {
    return load(storage);
  } catch {
    return {};
  }
};

function save(storage: GpsStorageAdapter, table: Table): void {
  storage.set(KEY, JSON.stringify(table));
}

/** Rows of finished rides above the limit go, the oldest first; rides still to send never go. */
function pruned(table: Table): Table {
  const finished = Object.entries(table)
    .filter(([, ride]) => ride.finished)
    .sort(([, a], [, b]) => Date.parse(a.start_time) - Date.parse(b.start_time));
  const surplus = finished.length - MAX_FINISHED_RIDES;
  if (surplus <= 0) return table;
  const next = { ...table };
  for (const [id] of finished.slice(0, surplus)) delete next[id];
  return next;
}

/** Numbers registered by this run of the app: their rows are not left by a dead process. */
const registeredHere = new Set<number>();
export const isRegisteredInThisRun = (id: number): boolean => registeredHere.has(id);

/**
 * A new local number and the request that creates the ride on the server when there is a network.
 * Only for a signed-in account: a ride nobody owns could never be sent.
 */
export function registerLocalRide(
  storage: GpsStorageAdapter,
  request: Omit<LocalRide, 'serverId' | 'attempts' | 'refused' | 'finished' | 'owner'> & {
    owner: number | null;
  },
  now: number = Date.now(),
): number | null {
  // Nothing here throws: without an owner or a usable table it returns null, and then no ride is
  // made on the phone and START fails (startWithoutNetwork).
  if (request.owner == null) return null;
  let table: Table;
  try {
    table = load(storage);
  } catch (error) {
    // Only a table that was read and is not one is replaced, after a copy of it is kept. Any other
    // failure (the storage itself) leaves everything as it is and no number is given.
    if (!(error instanceof RideTableUnreadable)) return null;
    firebaseCapture(error, 'LOCAL_RIDE_TABLE_UNREADABLE');
    try {
      keepUnreadable(storage, error.raw);
    } catch {
      return null;
    }
    table = {};
  }
  let id = -Math.floor(now / 1000);
  while (table[String(id)]) id -= 1;
  table[String(id)] = { ...request, owner: request.owner, attempts: 0 };
  try {
    save(storage, pruned(table));
  } catch (error) {
    firebaseCapture(error, 'LOCAL_RIDE_TABLE_UNWRITABLE');
    return null;
  }
  registeredHere.add(id);
  return id;
}

/** Every row of the table, for the sweep at launch. */
export function localRideRows(storage: GpsStorageAdapter): Array<[number, LocalRide]> {
  return Object.entries(tryLoad(storage)).map(([id, ride]) => [Number(id), ride]);
}

export function localRideOf(storage: GpsStorageAdapter, id: number): LocalRide | undefined {
  return tryLoad(storage)[String(id)];
}

/** The server's number when it is known, without asking. A number from the server is its own. */
export function knownServerId(storage: GpsStorageAdapter, id: number): number | undefined {
  return isLocalRideId(id) ? tryLoad(storage)[String(id)]?.serverId : id;
}

/** The local number of a ride the server numbered; the rider's screens know only the server's. */
export function localIdOfServerId(storage: GpsStorageAdapter, serverId: number): number | undefined {
  const found = Object.entries(tryLoad(storage)).find(([, ride]) => ride.serverId === serverId);
  return found ? Number(found[0]) : undefined;
}

/** The server has the whole ride; only the last such rides are kept. */
export function markLocalRideFinished(storage: GpsStorageAdapter, id: number): void {
  if (!isLocalRideId(id)) return;
  try {
    const table = load(storage);
    const ride = table[String(id)];
    if (!ride || ride.finished) return;
    table[String(id)] = { ...ride, finished: true };
    save(storage, pruned(table));
  } catch {
    // Unreadable: nothing is written over it.
  }
}

/** A ride the server refused for good, for the screens and the log. */
export function refusedLocalRides(
  storage: GpsStorageAdapter,
  owner?: number | null,
): { id: number; status: number; count: number }[] {
  return Object.entries(tryLoad(storage))
    .filter(([, ride]) => ride.refused && ride.serverId == null && (owner === undefined || ride.owner === owner))
    .map(([id, ride]) => ({ id: Number(id), status: ride.refused!.status, count: ride.refused!.count }));
}

/** "Send now": the rider asked, so the count of refusals starts over and the next ask is at once. */
export function resetRefusedLocalRides(storage: GpsStorageAdapter, owner: number | null): void {
  if (owner == null) return;
  try {
    const table = load(storage);
    let changed = false;
    for (const [id, ride] of Object.entries(table)) {
      if (ride.owner === owner && ride.refused && ride.serverId == null) {
        table[id] = { ...ride, refused: undefined };
        changed = true;
      }
    }
    if (changed) save(storage, table);
  } catch {
    // Unreadable: nothing is written over it.
  }
}

/** 401 means the sign-in, not the ride: it is asked again after signing in, never counted. */
const isPermanentRefusal = (status: number | undefined): status is number =>
  status != null && status >= 400 && status < 500 && status !== 401 && status !== 408 && status !== 429;

/** Whether a refused ride may be asked about again: hourly at first, daily after many, and after an update. */
function mayAskAgain(refused: NonNullable<LocalRide['refused']>, now: number): boolean {
  if (refused.appVersion !== getAppBuild().version) return true;
  // A clock set far back must not hold the question for years: later than a day is not a wait.
  return now >= refused.nextTryAt || refused.nextTryAt - now > REFUSED_MAX_WAIT_MS;
}

const creating = new Map<number, Promise<number | null>>();

const statusOf = (error: unknown): number | undefined => {
  const status = (error as { context?: { status?: unknown } } | null)?.context?.status;
  return typeof status === 'number' ? status : undefined;
};

/**
 * The server's number of the ride, created on the way when it does not exist yet. Null when it
 * cannot be had now (no network, a wait the server asked for, another account's ride, a refusal):
 * the caller keeps what it holds, and nothing is lost.
 */
export function ensureServerId(
  storage: GpsStorageAdapter,
  id: number,
  owner: number | null,
): Promise<number | null> {
  if (!isLocalRideId(id)) return Promise.resolve(id);
  let table: Table;
  try {
    table = load(storage);
  } catch {
    firebaseCapture(new RideTableUnreadable(''), 'LOCAL_RIDE_TABLE_UNREADABLE');
    return Promise.resolve(null);
  }
  const ride = table[String(id)];
  // The owner decides first: the number of another account's ride is not for this one.
  if (!ride || owner == null || ride.owner !== owner) return Promise.resolve(null);
  if (ride.serverId != null) return Promise.resolve(ride.serverId);
  if (ride.refused && !mayAskAgain(ride.refused, Date.now())) return Promise.resolve(null);
  const ctx = captureGpsDeliveryContext();
  if (!ctx || ctx.owner !== owner) return Promise.resolve(null);
  const running = creating.get(id);
  if (running) return running;
  const run = (async () => {
    // Counted here, not by those who ask: several may wait for this one answer.
    const request = rideRequest();
    try {
      request.begin();
      const body: Record<string, unknown> = { type: ride.type, start_time: ride.start_time };
      if (ride.event_id != null) body.event_id = ride.event_id;
      const res = await api.post<{ id: number; start_time?: string }>(API_PATHS_FULL.activitiesSessions, body);
      const serverId = res.data?.id;
      if (!serverId) throw new Error('Session create returned no id');
      // The account changed while the server answered: the answer is nobody's here. The same
      // request asked again by the right account gives the same ride.
      if (!isGpsDeliveryContextCurrent(ctx)) return null;
      // The server may hand back a ride that is open for this account instead of the one asked
      // for. Only the same moment, and a number no other ride of this phone has, is this ride.
      const sameMoment =
        typeof res.data.start_time === 'string' && Date.parse(res.data.start_time) === Date.parse(ride.start_time);
      const current = load(storage);
      const takenByOther = Object.entries(current).some(
        ([other, row]) => other !== String(id) && row.serverId === serverId,
      );
      if (!sameMoment || takenByOther) {
        firebaseCapture(new Error('Session create returned another ride'), 'LOCAL_RIDE_NUMBER_MISMATCH');
        return null;
      }
      if (current[String(id)]) {
        current[String(id)] = { ...current[String(id)]!, serverId, refused: undefined };
        save(storage, current);
      }
      return serverId;
    } catch (error) {
      // A wait the server asked for (Retry-After) holds every sender, not only this one.
      noteServerWait(error);
      const status = statusOf(error);
      const permanent = isPermanentRefusal(status);
      firebaseCapture(error, permanent ? 'LOCAL_RIDE_REFUSED' : 'LOCAL_RIDE_NUMBER_FAILED');
      try {
        const current = load(storage);
        const row = current[String(id)];
        if (row) {
          current[String(id)] = {
            ...row,
            attempts: row.attempts + 1,
            refused: permanent
              ? {
                  status,
                  count: (row.refused?.count ?? 0) + 1,
                  nextTryAt:
                    Date.now() + ((row.refused?.count ?? 0) + 1 >= MAX_REFUSALS ? REFUSED_SLOW_RETRY_MS : REFUSED_RETRY_MS),
                  appVersion: getAppBuild().version,
                }
              : row.refused,
          } as LocalRide;
          save(storage, current);
        }
      } catch {
        // Unreadable: nothing is written over it.
      }
      return null;
    } finally {
      request.done();
      creating.delete(id);
    }
  })();
  creating.set(id, run);
  return run;
}
