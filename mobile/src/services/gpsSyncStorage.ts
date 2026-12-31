/**
 * GPS sync persistence — pure helpers + MMKV keys (testable without native MMKV).
 */

import type { StartFix } from './rideStartFix';
import type { LocationObject } from 'expo-location';
import type { ElevationState } from './rideElevation';

export const GPS_BUFFER_SCHEMA_VERSION = 2;

export const GPS_STORAGE_KEYS = {
  BUFFER: 'gps_buffer',
  BUFFER_OVERFLOW: 'gps_buffer_overflow',
  OUTBOX: 'gps_outbox',
  BUFFER_SCHEMA: 'gps_buffer_schema',
  FILTER_STATE: 'gps_filter_state',
  POINT_SEQ_STATE: 'gps_point_seq_state',
  INGEST_PAUSE_UNTIL: 'gps_ingest_pause_until',
  TRACKING_STATE: 'tracking_state',
  /** Account boundary recorded independently of the tracking slot: a failed pause must not allow GPS. */
  OWNER_RECORDING_BOUNDARY: 'gps_owner_recording_boundary',
  CURRENT_STATS: 'current_stats',
  RECOVERY_PENDING: 'tracking_recovery_pending',
  /** Legacy single-slot session intent (read + migrated, never written). */
  PENDING_SESSION: 'pending_session',
  /** Durable session-create intents, at most one per owner. */
  PENDING_SESSIONS: 'pending_sessions',
  /** Independent fallback when the queue refuses a known collision write. */
  PENDING_SESSION_QUARANTINE: 'pending_session_quarantine',
  /** Legacy single-slot finalization record (read + migrated, never written). */
  PENDING_FINALIZATION: 'pending_finalization',
  /** Durable finalization queue keyed by activity_id. */
  PENDING_FINALIZATIONS: 'pending_finalizations',
  PENDING_METRICS: 'gps_pending_metrics',
  /** The oldest unsent point of the running ride and since when it waits. */
  WAITING_SINCE: 'gps_waiting_since',
  /** The last reload after a fatal error (crashReload.ts). */
  CRASH_RELOAD: 'gps_crash_reload',
  /** The last delivery of positions that was dealt with: its number and stretch (`noteLoss`). */
  LAST_DELIVERY: 'gps_last_delivery',
  /** STOP was pressed and the end of the ride is not recorded yet (`PressedStop`). */
  PRESSED_STOP: 'gps_pressed_stop',
} as const;

export type OutboxState = 'pending' | 'syncing' | 'acked';

export const MAX_BUFFER_SIZE = 2000;
export const OVERFLOW_CHUNK_SIZE = 500;

export interface GpsPoint {
  device_id: string;
  user_id: number | null;
  activity_id: number | null;
  lat: number;
  lon: number;
  /** `null`: not known. Points buffered by older versions have 0 then. */
  altitude_m: number | null;
  speed_ms: number;
  accuracy_m: number;
  timestamp: number;
  seq?: number;
  idempotency_key?: string;
  segment_break?: boolean;
}

export interface OutboxEntry {
  client_batch_id: string;
  points: GpsPoint[];
  created_at: number;
  attempts: number;
  state: OutboxState;
  activity_id?: number | null;
  point_count?: number;
  max_seq?: number;
  /** Account that recorded the batch. Absent on entries from older versions. */
  owner_user_id?: number | null;
  /** Some of its points could not be read. */
  incomplete?: boolean;
}

/** What asks the server for a ride. Asked again it stays the same, or the server makes a second ride. */
export interface SessionStart {
  type: string;
  start_time: string;
  event_id?: number;
  /**
   * Made with the START and stored with it. Absent on a ride started by an older version: the server
   * knows that one by its `start_time`, and an id added later would make it another ride.
   */
  client_request_id?: string;
}

/** Every request that creates a session, also a repeated one. */
export function sessionStartBody({ type, start_time, event_id, client_request_id }: SessionStart): Record<string, unknown> {
  return {
    type,
    start_time,
    ...(event_id != null && { event_id }),
    ...(client_request_id && { client_request_id }),
  };
}

export interface PendingSessionPayload extends SessionStart {
  created_at: number;
  attempts: number;
  /** Account that started the ride. Absent on intents from older versions. */
  owner_user_id?: number | null;
  /** A request may have committed; never discard its identity merely because GPS has not started. */
  handoff_pending?: true;
  /** Server response durably stored before handing the session to GPS. */
  returned_activity_id?: number;
  /** The returned ID was already bound to another/ended recording; hold for reconciliation. */
  handoff_conflict?: true;
  /** Existing local ride IDs observed before or while this request is unresolved. */
  handoff_blocked_ids?: number[];
}

export interface PendingFinalizationPayload {
  activity_id: number;
  distance_m: number;
  attempts: number;
  /**
   * ISO instant the rider pressed STOP, recorded before any I/O. Retries and
   * post-restart recovery report this, not the (later) time they happen to run.
   * Absent on records written by older app versions.
   */
  end_time?: string;
  /**
   * Whole seconds of the ride at that instant, as on the ride screen: without the pauses.
   * Absent on records written by older app versions and when it is not known.
   */
  ride_seconds?: number;
  /** Whole metres. Absent when the climb of the whole ride is not known (`climbKnown`). */
  elevation_gain_m?: number;
  /** Account that recorded the ride. Absent on records from older versions. */
  owner_user_id?: number | null;
  /** Local recording identity, never sent to the server. Absent on older records. */
  stop_scope?: { ride: string; leg: number };
}

/** Exact START request and the recording slot that accepted it. Never sent to the server. */
export interface StartSlotBinding extends SessionStart {
  activityId: number;
  owner: number | null;
  created_at: number;
  rideStartMs: number;
  leg: number;
}

export interface TrackingState {
  /** Absent on rides predating the durable START handoff. */
  startSlot?: StartSlotBinding;
  /** True only while the GPS producer is allowed to append new ride points. */
  isTracking: boolean;
  /** Persisted Ride lifecycle state. PAUSED survives process death. */
  isPaused?: boolean;
  /** Wall-clock instant when the current pause started. */
  pausedAtMs?: number | null;
  /**
   * The phone clock at the same moment. The stops are counted on the phone clock (the points carry
   * its times), while `pausedAtMs` is on the clock of the ride (#772): after a clock set back the
   * two differ, and the stop before a pause must be measured on one clock.
   */
  pausedWallMs?: number | null;
  /** Sum of completed pause intervals, excluded from ride elapsed time. */
  accumulatedPausedMs?: number;
  /** Forces the first accepted point after resume to start a new route segment. */
  resumeSegmentBreakPending?: boolean;
  activityId: number | null;
  deviceId: string;
  userId: number | null;
  lastCoord: [number, number] | null;
  lastAltitude: number | null;
  resolution?: string;
  /** Start or resume by the phone clock. Absent in a ride begun with an older version. */
  recordingSince?: ClockReading;
  /** The first position, not recorded yet: it may be older than the start (#561). */
  heldPosition?: HeldPosition;
  /** Positions were lost, or may have been, since the last recorded or held one (#973). */
  lossPending?: boolean;
  /**
   * How far the delivery with number `n` is dealt with: up to its position `at`. Written together with
   * what that position changed, so a delivery that broke off goes on from there and nothing is
   * recorded twice (#973).
   */
  delivered?: { n: number; at: number };
}

/** The phone clock, and how far it is from the clock nobody can set. */
export interface ClockReading {
  wallMs: number;
  offsetMs: number;
}

export interface HeldPosition {
  position: Pick<LocationObject, 'coords' | 'timestamp'>;
  /** The next free number then; a higher one now: the position is already decided. */
  nextSeq: number;
  /**
   * `resumeSegmentBreakPending` then. A pause changes it, but a point sent before a power
   * loss and recorded again after it has to be the same, or the server refuses the ride.
   */
  segmentBreak?: boolean;
  /** `lossPending` then: what is lost after the held position is another loss. */
  loss?: boolean;
}

function isHeldPosition(value: unknown): value is HeldPosition {
  const held = value as Partial<HeldPosition> | null;
  const { coords, timestamp } = held?.position ?? {};
  return [timestamp, coords?.latitude, coords?.longitude, held?.nextSeq].every(Number.isFinite);
}

export function readClock(): ClockReading {
  const wallMs = Date.now();
  return { wallMs, offsetMs: wallMs - performance.now() };
}

export interface TrackingStats {
  distanceM: number;
  /** Straight line through the gaps in the recording; not a part of `distanceM`. */
  unrecordedM?: number;
  /** Time of those gaps. Absent when the time of any of them is not known. */
  unrecordedS?: number;
  /**
   * Ride time spent standing without a pause (lights, a rest). A part of the ride time and
   * of no gap; only the average leaves it out. Absent: none counted.
   */
  stoppedS?: number;
  /** The part of `distanceM` counted during that time; the average leaves it out too. */
  stoppedM?: number;
  paceSecPerKm: number;
  elevationGainM: number;
  speedMs: number;
  batteryPct: number;
  pendingPoints: number;
  /** Something waits longer than the usual sending takes; the status bar says it. */
  deliveryOverdue?: boolean;
  /** A stopped ride is not delivered: the only thing the rider is called for (#556). */
  rideUndelivered?: boolean;
  /** The phone receives GPS now. Absent while the ride is paused: GPS is off. */
  gpsSignal?: boolean;
  /** Wall-clock ride seconds when tracking (honest UX, ADR 011). */
  rideWallClockS?: number;
  /** Sum of intervals between accepted GPS samples. */
  gpsActiveTimeS?: number;
  ingestPaused?: boolean;
  lastAckAt?: number | null;
  /** Latest GPS fix [lon, lat] while tracking. */
  lastCoord?: [number, number] | null;
  headingDeg?: number | null;
}

export interface GpsStorageAdapter {
  getString(key: string): string | undefined | null;
  set(key: string, value: string): void;
  delete(key: string): void;
}

/** A record that cannot be read counts as missing. */
export function parseJson<T>(raw: string | undefined | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/** Damaged text may still be valid JSON of another shape, e.g. `null`. */
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Have the buffer or the queue lost points? Not known (`null`) when the process starts. Whoever
 * reads a damaged record notes it here: the next write makes it whole again. See renumberAfterLoss.
 */
let pointsLost: boolean | null = null;

function readList(storage: GpsStorageAdapter, key: string): unknown[] {
  const raw = storage.getString(key);
  if (!raw) return [];
  const list = parseJson<unknown>(raw, null);
  if (Array.isArray(list)) return list;
  pointsLost = true;
  return [];
}

function readable<T>(items: unknown[], isGood: (item: unknown) => boolean = isRecord): T[] {
  const good = items.filter(isGood);
  if (good.length !== items.length) pointsLost = true;
  return good as T[];
}

export type CountedPoint = Pick<GpsPoint, 'lat' | 'lon' | 'accuracy_m' | 'timestamp'>;
/** The numbers of the ride in the slot, as they are stored. */
export type StoredStats = Pick<
  TrackingStats,
  'distanceM' | 'elevationGainM' | 'speedMs' | 'paceSecPerKm' | 'batteryPct' | 'pendingPoints' | 'unrecordedM' | 'unrecordedS' | 'stoppedS' | 'stoppedM' | 'gpsActiveTimeS'
> & {
  countedTo?: CountedPoint;
  /** Present while the ride waits for its first accurate position (#701). */
  startFix?: StartFix;
  /** When, by the phone clock, the ride was last counted: a stop still going on is told by it. */
  countedAtMs?: number;
  /** Where the counting of the climb stands. Absent after an older version of the app. */
  elevation?: ElevationState;
  /**
   * Written at the start and with every position: `false` until an altitude came, then `true`.
   * Absent when an older version counted any part of the ride, or the counting failed: then
   * `elevationGainM` is not the climb of the ride.
   */
  climbKnown?: boolean;
  /** The part of `distanceM` without an altitude. */
  climbMissedM?: number;
};

/**
 * What cannot be read counts from zero again, so the ride keeps a too short distance; its
 * points are kept apart and all stay. A ride that cannot be ended would be worse.
 */
export function loadCurrentStats(storage: GpsStorageAdapter): StoredStats {
  const raw = parseJson<unknown>(storage.getString(GPS_STORAGE_KEYS.CURRENT_STATS), null);
  const stored = (isRecord(raw) ? raw : {}) as Partial<StoredStats>;
  const known = (value: unknown) => (Number.isFinite(value) ? (value as number) : undefined);
  const { countedTo, startFix } = stored;
  return {
    ...stored,
    distanceM: known(stored.distanceM) ?? 0,
    elevationGainM: known(stored.elevationGainM) ?? 0,
    speedMs: known(stored.speedMs) ?? 0,
    paceSecPerKm: known(stored.paceSecPerKm) ?? 0,
    batteryPct: known(stored.batteryPct) ?? 1,
    pendingPoints: known(stored.pendingPoints) ?? 0,
    unrecordedM: known(stored.unrecordedM),
    unrecordedS: known(stored.unrecordedS),
    stoppedS: known(stored.stoppedS),
    stoppedM: known(stored.stoppedM),
    countedAtMs: known(stored.countedAtMs),
    gpsActiveTimeS: known(stored.gpsActiveTimeS),
    climbKnown:
      known(stored.elevationGainM) !== undefined && typeof stored.climbKnown === 'boolean' ? stored.climbKnown : undefined,
    climbMissedM: known(stored.climbMissedM),
    countedTo: [countedTo?.lat, countedTo?.lon, countedTo?.timestamp, countedTo?.accuracy_m].every(Number.isFinite)
      ? countedTo
      : undefined,
    startFix: Number.isFinite(startFix?.heldM) ? startFix : undefined,
  };
}

function migratePoint(point: GpsPoint, seq: number, activityId: number | null): GpsPoint {
  if (point.seq != null && point.idempotency_key) return point;
  const ts = point.timestamp;
  const nextSeq = point.seq ?? seq;
  return {
    ...point,
    seq: nextSeq,
    idempotency_key:
      point.idempotency_key ??
      `${activityId ?? 'na'}:${ts}:${nextSeq}`,
  };
}

export function ensureBufferSchema(storage: GpsStorageAdapter): void {
  const version = parseInt(
    storage.getString(GPS_STORAGE_KEYS.BUFFER_SCHEMA) ?? '1',
    10,
  );
  if (version >= GPS_BUFFER_SCHEMA_VERSION) return;

  const state = loadTrackingState(storage);
  const activityId = state?.activityId ?? null;
  let seq = 0;
  const buf = loadBuffer(storage).map((p) => migratePoint(p, ++seq, activityId));
  if (buf.length > 0) saveBuffer(storage, buf);

  const outbox = loadOutbox(storage).map((entry) => ({
    ...entry,
    state: entry.state ?? 'pending',
    points: entry.points.map((p) => migratePoint(p, ++seq, entry.activity_id ?? activityId)),
  }));
  if (outbox.length > 0) saveOutbox(storage, outbox);

  storage.set(GPS_STORAGE_KEYS.BUFFER_SCHEMA, String(GPS_BUFFER_SCHEMA_VERSION));
}

function pointIdentity(point: GpsPoint): string {
  if (point.idempotency_key) return `key:${point.idempotency_key}`;
  return [
    'legacy',
    point.activity_id ?? 'na',
    point.timestamp,
    point.lat,
    point.lon,
    point.seq ?? 'na',
  ].join(':');
}

export function loadBuffer(storage: GpsStorageAdapter): GpsPoint[] {
  const main = readList(storage, GPS_STORAGE_KEYS.BUFFER);
  const overflow = readList(storage, GPS_STORAGE_KEYS.BUFFER_OVERFLOW);
  // saveBuffer writes two keys; a process death between them can leave the same
  // point in both. A point is one identity, whatever was left behind.
  const seen = new Set<string>();
  const unique: GpsPoint[] = [];
  for (const p of readable<GpsPoint>(overflow.flat().concat(main))) {
    const id = pointIdentity(p);
    if (seen.has(id)) continue;
    seen.add(id);
    unique.push(p);
  }
  return unique;
}

/**
 * Drop buffered points that are already part of an outbox batch. The upload
 * path writes the batch to the outbox first and clears the buffer second; a
 * process death in between leaves both, and re-batching them would give the
 * same sequence numbers a second client_batch_id.
 */
export function reconcileBufferWithOutbox(storage: GpsStorageAdapter): void {
  const buffer = loadBuffer(storage);
  if (buffer.length === 0) return;
  const inOutbox = new Set<string>();
  for (const e of loadOutbox(storage)) {
    for (const p of e.points) inOutbox.add(pointIdentity(p));
  }
  if (inOutbox.size === 0) return;
  const remaining = buffer.filter((p) => !inOutbox.has(pointIdentity(p)));
  if (remaining.length === buffer.length) return;
  if (remaining.length === 0) clearBuffer(storage);
  else saveBuffer(storage, remaining);
}

/**
 * Persist the buffer. Above MAX_BUFFER_SIZE it is stored in two keys (oldest
 * points in the overflow chunks, the newest MAX_BUFFER_SIZE in the main key)
 * and a process death can fall between the two writes. loadBuffer merges both
 * and drops repeats, so the order must be chosen so that EVERY intermediate
 * state still contains every point that must survive:
 *  - growing (append): overflow first - the oldest point leaving the main key
 *    must already be in the overflow when the main key shrinks;
 *  - shrinking (points removed): main first - the points that move from the
 *    overflow into the main key must be in the main key before the overflow
 *    is cut down.
 */
export function saveBuffer(
  storage: GpsStorageAdapter,
  points: GpsPoint[],
  direction: 'grow' | 'shrink' = 'shrink',
): void {
  if (points.length <= MAX_BUFFER_SIZE) {
    storage.set(GPS_STORAGE_KEYS.BUFFER, JSON.stringify(points));
    storage.delete(GPS_STORAGE_KEYS.BUFFER_OVERFLOW);
    return;
  }
  const overflowCount = points.length - MAX_BUFFER_SIZE;
  const overflowPoints = points.slice(0, overflowCount);
  const chunks: GpsPoint[][] = [];
  for (let i = 0; i < overflowPoints.length; i += OVERFLOW_CHUNK_SIZE) {
    chunks.push(overflowPoints.slice(i, i + OVERFLOW_CHUNK_SIZE));
  }
  const writeOverflow = () => storage.set(GPS_STORAGE_KEYS.BUFFER_OVERFLOW, JSON.stringify(chunks));
  const writeMain = () =>
    storage.set(GPS_STORAGE_KEYS.BUFFER, JSON.stringify(points.slice(overflowCount)));
  if (direction === 'grow') {
    writeOverflow();
    writeMain();
  } else {
    writeMain();
    writeOverflow();
  }
}

export function appendToBuffer(storage: GpsStorageAdapter, point: GpsPoint): void {
  const buf = loadBuffer(storage);
  buf.push(point);
  saveBuffer(storage, buf, 'grow');
}

export function clearBuffer(storage: GpsStorageAdapter): void {
  storage.delete(GPS_STORAGE_KEYS.BUFFER);
  storage.delete(GPS_STORAGE_KEYS.BUFFER_OVERFLOW);
}

export function removePointsFromBuffer(
  storage: GpsStorageAdapter,
  toRemove: GpsPoint[],
): void {
  if (toRemove.length === 0) return;
  const removeKeys = new Set(toRemove.map(pointIdentity));
  const remaining = loadBuffer(storage).filter((p) => !removeKeys.has(pointIdentity(p)));
  if (remaining.length === 0) {
    clearBuffer(storage);
  } else {
    saveBuffer(storage, remaining);
  }
}

export function loadOutbox(storage: GpsStorageAdapter): OutboxEntry[] {
  return readable<OutboxEntry>(
    readList(storage, GPS_STORAGE_KEYS.OUTBOX),
    (entry) => isRecord(entry) && Array.isArray(entry.points),
  ).flatMap((entry) => {
    // Written back like this, and then the process ended: nobody numbered the rest yet.
    if (entry.incomplete) pointsLost = true;
    const points = readable<GpsPoint>(entry.points);
    if (points.length === entry.points.length) return [entry];
    return points.length > 0 ? [{ ...entry, points, incomplete: true }] : [];
  });
}

/**
 * Persist every unacknowledged batch. A previous 50-entry cap silently dropped
 * the oldest pending rides during long offline periods; durability is more
 * important than bounding this local queue. Entries are removed only after ACK.
 */
export function saveOutbox(storage: GpsStorageAdapter, entries: OutboxEntry[]): void {
  storage.set(GPS_STORAGE_KEYS.OUTBOX, JSON.stringify(entries));
}

export function appendToOutbox(
  storage: GpsStorageAdapter,
  entry: OutboxEntry,
): void {
  const outbox = loadOutbox(storage);
  outbox.push({
    ...entry,
    state: entry.state ?? 'pending',
    point_count: entry.point_count ?? entry.points.length,
  });
  saveOutbox(storage, outbox);
}

export function updateOutboxEntry(
  storage: GpsStorageAdapter,
  clientBatchId: string,
  patch: Partial<OutboxEntry>,
): void {
  saveOutbox(
    storage,
    loadOutbox(storage).map((e) =>
      e.client_batch_id === clientBatchId ? { ...e, ...patch } : e,
    ),
  );
}

/** The last number given in each ride. Only reads. */
export function loadPointSeqState(storage: GpsStorageAdapter): Record<string, number> {
  const state = parseJson<unknown>(storage.getString(GPS_STORAGE_KEYS.POINT_SEQ_STATE), {});
  return isRecord(state) ? (state as Record<string, number>) : {};
}

/**
 * Numbers of points are given in blocks: 1, 2, 3… above a multiple of this. The server
 * knows the size too (route_reconciliation.py) and checks each block for gaps.
 */
const SEQ_BLOCK = 1_000_000;

/** One batch holds numbers of one block only: they have to follow each other. */
export function sameSeqBlock(a: number | undefined, b: number | undefined): boolean {
  return Math.floor((a ?? 0) / SEQ_BLOCK) === Math.floor((b ?? 0) / SEQ_BLOCK);
}

/**
 * First number for a ride that another process has recorded before. After a sudden
 * power loss the store may be older than what was already sent (#542), so the numbers
 * that follow here may have been used. A block named after the time of the point has
 * not: every point sent before is older.
 */
export function firstPointSeqOfProcess(
  storage: GpsStorageAdapter,
  activityId: number,
  timestampMs: number,
): number {
  const known = Math.floor(peekNextPointSeq(storage, activityId) / SEQ_BLOCK);
  return Math.max(Math.floor(timestampMs / 1000), known + 1) * SEQ_BLOCK + 1;
}

/**
 * Next free sequence number for an activity WITHOUT consuming it. The number
 * is monotonic for the whole activity, including after ACKed batches have been
 * removed from both the buffer and outbox. Only accepted points may consume a
 * number (see commitPointSeq): a gap in the sequence makes the server refuse
 * finalization (sequence_range_incomplete).
 */
export function peekNextPointSeq(storage: GpsStorageAdapter, activityId: number): number {
  const state = loadPointSeqState(storage);
  const key = String(activityId);
  let maxSeq = Number.isFinite(state[key]) ? state[key]! : 0;
  for (const p of loadBuffer(storage)) {
    if (p.activity_id === activityId && p.seq != null) maxSeq = Math.max(maxSeq, p.seq);
  }
  for (const e of loadOutbox(storage)) {
    if (e.activity_id === activityId) {
      if (e.max_seq != null) maxSeq = Math.max(maxSeq, e.max_seq);
      for (const p of e.points) {
        if (p.seq != null) maxSeq = Math.max(maxSeq, p.seq);
      }
    }
  }
  return maxSeq + 1;
}

/**
 * Was no point of this ride ever recorded, for sure? Numbers are kept until the server has
 * the ride; when the note about them, or only about this ride, is damaged, nobody knows.
 */
export function hasNoPoints(storage: GpsStorageAdapter, ride: PendingFinalizationPayload): boolean {
  const numbers = parseJson<unknown>(storage.getString(GPS_STORAGE_KEYS.POINT_SEQ_STATE) ?? '{}', null);
  if (!isRecord(numbers)) return false;
  const last = numbers[String(ride.activity_id)];
  if (last !== undefined && !Number.isFinite(last)) return false;
  return !(ride.distance_m > 0) && peekNextPointSeq(storage, ride.activity_id) === 1;
}

/**
 * Record that `seq` was used. Call AFTER the point is in the durable buffer:
 * a crash in between only leaves the (harmless) lower persisted floor, because
 * peekNextPointSeq also scans the buffer and outbox.
 */
export function commitPointSeq(
  storage: GpsStorageAdapter,
  activityId: number,
  seq: number,
): void {
  const state = loadPointSeqState(storage);
  const key = String(activityId);
  if ((state[key] ?? 0) >= seq) return;
  storage.set(GPS_STORAGE_KEYS.POINT_SEQ_STATE, JSON.stringify({ ...state, [key]: seq }));
}

/** Peek + commit in one step (callers that append immediately and cannot be rejected). */
export function nextPointSeq(storage: GpsStorageAdapter, activityId: number): number {
  const seq = peekNextPointSeq(storage, activityId);
  commitPointSeq(storage, activityId, seq);
  return seq;
}

export function clearPointSeq(storage: GpsStorageAdapter, activityId: number): void {
  const state = loadPointSeqState(storage);
  const key = String(activityId);
  if (!(key in state)) return;
  delete state[key];
  if (Object.keys(state).length === 0) {
    storage.delete(GPS_STORAGE_KEYS.POINT_SEQ_STATE);
  } else {
    storage.set(GPS_STORAGE_KEYS.POINT_SEQ_STATE, JSON.stringify(state));
  }
}

export function buildGpsPoint(
  base: Omit<GpsPoint, 'seq' | 'idempotency_key'>,
  seq: number,
): GpsPoint {
  return {
    ...base,
    seq,
    idempotency_key: `${base.activity_id ?? 'na'}:${base.timestamp}:${seq}`,
  };
}

/**
 * Points were lost with a damaged buffer or queue. Numbers that go on behind them would leave
 * a gap, and the server does not finish such a ride (sequence_range_incomplete). So whatever
 * has not been sent, and all that follows, is numbered in a new block of its ride.
 *
 * Whole batches of the queue keep their numbers: the server may already have them. It may also
 * have some of the points numbered here; it counts a point of the same time and place once.
 * Written so that after a sudden end it can be done again.
 */
export function renumberAfterLoss(storage: GpsStorageAdapter): void {
  if (pointsLost === false) return;
  const buffer = loadBuffer(storage);
  const outbox = loadOutbox(storage);
  if (!pointsLost) {
    pointsLost = false;
    return;
  }

  const place = (p: GpsPoint) => `${p.activity_id}:${p.timestamp}`;
  const buffered = new Set(buffer.map(place));
  const unsent = outbox
    .flatMap((e) => (e.incomplete ? e.points : []))
    .filter((p) => !buffered.has(place(p)))
    .concat(buffer);
  const seqState = loadPointSeqState(storage);
  const state = loadTrackingState(storage);
  const rides = [...Object.keys(seqState).map(Number), state?.activityId]
    .concat(unsent.map((p) => p.activity_id), outbox.map((e) => e.activity_id))
    .filter((id): id is number => Number.isFinite(id));
  const next = new Map(rides.map((id) => [id, peekNextPointSeq(storage, id)]));
  const last = new Map(rides.map((id) => [id, firstPointSeqOfProcess(storage, id, Date.now()) - 1]));
  const numbered = unsent.map((p) => {
    if (p.activity_id == null) return p;
    const seq = last.get(p.activity_id)! + 1;
    last.set(p.activity_id, seq);
    return buildGpsPoint(p, seq);
  });

  storage.set(GPS_STORAGE_KEYS.POINT_SEQ_STATE, JSON.stringify({ ...seqState, ...Object.fromEntries(last) }));
  const held = state?.heldPosition;
  if (held && state.activityId != null && next.get(state.activityId)! <= held.nextSeq) {
    // Still not recorded: its note about the next free number moves along.
    const nextSeq = last.get(state.activityId)! + 1;
    storage.set(
      GPS_STORAGE_KEYS.TRACKING_STATE,
      JSON.stringify({ ...state, heldPosition: { ...held, nextSeq } }),
    );
  }
  if (numbered.length > 0) saveBuffer(storage, numbered);
  else clearBuffer(storage);
  saveOutbox(storage, outbox.filter((e) => !e.incomplete));
  pointsLost = false;
}

/**
 * The longest a pause after 429/503 may last from now. It is stored by the phone clock, so a
 * clock set back would make it as much longer (#776); nothing that the server asks for is longer.
 */
export const MAX_INGEST_PAUSE_MS = 15 * 60_000;

/** A pause, never longer from now than the longest there is. */
export function cappedIngestPause(untilMs: number, now: number = Date.now()): number {
  return Math.min(untilMs, now + MAX_INGEST_PAUSE_MS);
}

export function getIngestPauseUntil(storage: GpsStorageAdapter): number {
  const raw = storage.getString(GPS_STORAGE_KEYS.INGEST_PAUSE_UNTIL);
  if (!raw) return 0;
  const n = parseInt(raw, 10);
  if (!Number.isFinite(n)) return 0;
  const capped = cappedIngestPause(n);
  // Kept as cut: measured from a later "now" it would never end.
  if (capped !== n) storage.set(GPS_STORAGE_KEYS.INGEST_PAUSE_UNTIL, String(capped));
  return capped;
}

export function setIngestPauseUntil(storage: GpsStorageAdapter, untilMs: number): void {
  if (untilMs <= Date.now()) {
    storage.delete(GPS_STORAGE_KEYS.INGEST_PAUSE_UNTIL);
  } else {
    storage.set(GPS_STORAGE_KEYS.INGEST_PAUSE_UNTIL, String(cappedIngestPause(untilMs)));
  }
}

export function isIngestPaused(storage: GpsStorageAdapter): boolean {
  return getIngestPauseUntil(storage) > Date.now();
}

export function removeOutboxEntry(
  storage: GpsStorageAdapter,
  clientBatchId: string,
): void {
  const outbox = loadOutbox(storage);
  const entry = outbox.find((e) => e.client_batch_id === clientBatchId);
  if (entry) {
    // Persist the highest sequence number BEFORE the points disappear: once a
    // confirmed batch is gone, nothing else remembers how far the ride got, and
    // a number could be handed out a second time after a restart.
    const maxByActivity = new Map<number, number>();
    for (const p of entry.points) {
      if (p.activity_id != null && p.seq != null) {
        maxByActivity.set(p.activity_id, Math.max(maxByActivity.get(p.activity_id) ?? 0, p.seq));
      }
    }
    for (const [activityId, seq] of maxByActivity) commitPointSeq(storage, activityId, seq);
  }
  saveOutbox(
    storage,
    outbox.filter((e) => e.client_batch_id !== clientBatchId),
  );
}

/** Unacknowledged points (buffer + outbox) that belong to one ride. */
export function pendingPointCountForActivity(
  storage: GpsStorageAdapter,
  activityId: number,
): number {
  const buffered = loadBuffer(storage).filter((p) => p.activity_id === activityId).length;
  const queued = loadOutbox(storage).reduce(
    (n, e) =>
      e.state === 'acked'
        ? n
        : n +
      (e.activity_id != null
        ? e.activity_id === activityId
          ? e.points.length
          : 0
        : e.points.filter((p) => p.activity_id === activityId).length),
    0,
  );
  return buffered + queued;
}

/** Single recorded owner of a set of points, or null when unknown/mixed. */
function uniformPointOwner(points: GpsPoint[]): number | null {
  let owner: number | null = null;
  for (const p of points) {
    if (p.user_id == null) return null;
    if (owner == null) owner = p.user_id;
    else if (owner !== p.user_id) return null;
  }
  return owner;
}

/** Owner recorded on the batch, else the one recorded on its points (older versions). */
export function ownerOfOutboxEntry(entry: OutboxEntry): number | null {
  return entry.owner_user_id ?? uniformPointOwner(entry.points);
}

/**
 * An app from before one batch meant one ride took the oldest points of the buffer, whatever they
 * were, under the number of the first ride: also two rides of two accounts together. Such a batch
 * is divided by ride before anything is decided about it, so that an owner, the count of what
 * waits and the sending concern one ride (#471). One write, so it is divided whole or not at all.
 * The parts are new batches: with new numbers, because the server may know the old one with other
 * content, and not sent, whatever the old one was. An `acked` one too: the server does not confirm
 * two rides together, so that says nothing about each of them, and `acked` is removed without
 * sending. A point it already has is stored once. A batch of one ride is not touched.
 */
export function splitMixedBatches(storage: GpsStorageAdapter): void {
  const outbox = loadOutbox(storage);
  const divided = outbox.flatMap((entry) => {
    const entryRide = entry.activity_id ?? entry.points[0]?.activity_id ?? null;
    // A point without a ride stays where it was.
    const rideOf = (point: GpsPoint) => point.activity_id ?? entryRide;
    const rides = [...new Set(entry.points.map(rideOf))];
    if (rides.length <= 1) return [entry];
    return rides.map((ride): OutboxEntry => {
      const points = entry.points.filter((point) => rideOf(point) === ride);
      return {
        client_batch_id: createClientBatchId(),
        points,
        created_at: entry.created_at,
        attempts: 0,
        state: 'pending',
        activity_id: ride,
        // Not the owner of the whole batch: a later version may have given it to the first one.
        owner_user_id: uniformPointOwner(points),
        point_count: points.length,
        max_seq: points.reduce<number | undefined>(
          (max, { seq }) => (seq == null ? max : Math.max(max ?? seq, seq)),
          undefined,
        ),
        // Whose points are missing is not known: each part is numbered again (renumberAfterLoss).
        ...(entry.incomplete && { incomplete: true }),
      };
    });
  });
  if (divided.length !== outbox.length) saveOutbox(storage, divided);
}

/**
 * Owner of a queued finalization. Older records carry none; only a recorded
 * fact may stand in (the owner stored on that ride's undelivered points or on
 * its tracking state). Otherwise the record is unowned and is held.
 */
export function ownerOfFinalization(
  storage: GpsStorageAdapter,
  entry: PendingFinalizationPayload,
): number | null {
  if (entry.owner_user_id != null) return entry.owner_user_id;
  const points = loadBuffer(storage).filter((p) => p.activity_id === entry.activity_id);
  for (const e of loadOutbox(storage)) {
    if (e.activity_id === entry.activity_id || e.points.some((p) => p.activity_id === entry.activity_id)) {
      points.push(...e.points.filter((p) => p.activity_id === entry.activity_id));
    }
  }
  const fromPoints = points.length > 0 ? uniformPointOwner(points) : null;
  if (fromPoints != null) return fromPoints;
  const state = loadTrackingState(storage);
  return state?.activityId === entry.activity_id ? (state.userId ?? null) : null;
}

/** Undelivered points that belong to one account (buffer + outbox, acked batches excluded). */
export function pendingPointCountForOwner(
  storage: GpsStorageAdapter,
  owner: number | null,
): number {
  if (owner == null) return 0;
  const buffered = loadBuffer(storage).filter((p) => p.user_id === owner).length;
  const queued = loadOutbox(storage).reduce(
    (n, e) => (e.state !== 'acked' && ownerOfOutboxEntry(e) === owner ? n + e.points.length : n),
    0,
  );
  return buffered + queued;
}

/** Activity ids of recorded data that has no owner at all (written by older versions). */
export function listUnownedActivityIds(storage: GpsStorageAdapter): number[] {
  const ids = new Set<number>();
  for (const p of loadBuffer(storage)) {
    if (p.user_id == null && p.activity_id != null) ids.add(p.activity_id);
  }
  for (const e of loadOutbox(storage)) {
    if (ownerOfOutboxEntry(e) != null) continue;
    const id = e.activity_id ?? e.points[0]?.activity_id;
    if (id != null) ids.add(id);
  }
  for (const f of loadPendingFinalizations(storage)) {
    if (ownerOfFinalization(storage, f) == null) ids.add(f.activity_id);
  }
  return [...ids];
}

/**
 * Attach an owner to unowned data of one activity. Only call after the server
 * confirmed in that account's own session that the ride is theirs. Every step
 * is idempotent, so a process death between steps is completed by a re-run.
 */
export function assignOwnerToActivity(
  storage: GpsStorageAdapter,
  activityId: number,
  owner: number,
): void {
  const outbox = loadOutbox(storage);
  let outboxChanged = false;
  const stamped = outbox.map((e) => {
    const id = e.activity_id ?? e.points[0]?.activity_id;
    if (id !== activityId || ownerOfOutboxEntry(e) != null) return e;
    outboxChanged = true;
    return {
      ...e,
      owner_user_id: owner,
      points: e.points.map((p) => (p.user_id == null ? { ...p, user_id: owner } : p)),
    };
  });
  if (outboxChanged) saveOutbox(storage, stamped);

  const buffer = loadBuffer(storage);
  if (buffer.some((p) => p.activity_id === activityId && p.user_id == null)) {
    saveBuffer(
      storage,
      buffer.map((p) => (p.activity_id === activityId && p.user_id == null ? { ...p, user_id: owner } : p)),
    );
  }

  const queue = loadPendingFinalizations(storage);
  let queueChanged = false;
  for (const f of queue) {
    if (f.activity_id !== activityId || f.owner_user_id != null) continue;
    const derived = ownerOfFinalization(storage, f);
    if (derived == null || derived === owner) {
      f.owner_user_id = owner;
      queueChanged = true;
    }
  }
  if (queueChanged) writeFinalizationQueue(storage, queue);
}

export function pendingPointCount(storage: GpsStorageAdapter): number {
  return (
    loadBuffer(storage).length +
    loadOutbox(storage).reduce((n, e) => (e.state === 'acked' ? n : n + e.points.length), 0)
  );
}

export function loadTrackingState(storage: GpsStorageAdapter): TrackingState | null {
  const raw = storage.getString(GPS_STORAGE_KEYS.TRACKING_STATE);
  if (!raw) return null;
  const state = parseJson<TrackingState | null>(raw, null);
  if (state?.heldPosition == null || isHeldPosition(state.heldPosition)) return state;
  // A damaged note must not stop the ride: it goes on without that one position.
  return { ...state, heldPosition: undefined };
}

/** START is destructive to the old slot: unlike recovery, it must distinguish damage from absence. */
export function readTrackingStateForStart(storage: GpsStorageAdapter): TrackingState | null {
  const raw = storage.getString(GPS_STORAGE_KEYS.TRACKING_STATE);
  if (raw == null) return null;
  const state: unknown = JSON.parse(raw);
  const optionalNumber = (v: unknown) => v == null || Number.isFinite(v);
  if (!isRecord(state) || typeof state.isTracking !== 'boolean' ||
      (state.isPaused !== undefined && typeof state.isPaused !== 'boolean') ||
      (state.isTracking && state.isPaused) ||
      !(state.activityId === null || (Number.isSafeInteger(state.activityId) && state.activityId !== 0)) ||
      !(state.userId === null || (Number.isSafeInteger(state.userId) && (state.userId as number) > 0)) ||
      (state.deviceId !== undefined && typeof state.deviceId !== 'string') ||
      !optionalNumber(state.pausedAtMs) || !optionalNumber(state.pausedWallMs) ||
      !optionalNumber(state.accumulatedPausedMs) ||
      (state.recordingSince !== undefined && (!isRecord(state.recordingSince) ||
        !Number.isFinite(state.recordingSince.wallMs) || !Number.isFinite(state.recordingSince.offsetMs))) ||
      (state.heldPosition != null && !isHeldPosition(state.heldPosition)) ||
      (state.startSlot !== undefined && (!isRecord(state.startSlot) ||
        !Number.isSafeInteger(state.startSlot.activityId) || (state.startSlot.activityId as number) <= 0 ||
        !(state.startSlot.owner === null || (Number.isSafeInteger(state.startSlot.owner) && (state.startSlot.owner as number) > 0)) ||
        !Number.isFinite(state.startSlot.rideStartMs) || !Number.isFinite(state.startSlot.leg) ||
        !isSessionPayload({ ...state.startSlot, attempts: 0, owner_user_id: state.startSlot.owner })))) {
    throw new Error('Tracking state is damaged');
  }
  return state as unknown as TrackingState;
}

export function pauseTrackingState(
  state: TrackingState,
  nowMs: number,
  wallMs: number = Date.now(),
): TrackingState {
  return {
    ...state,
    isTracking: false,
    isPaused: true,
    pausedAtMs: nowMs,
    pausedWallMs: wallMs,
    accumulatedPausedMs: state.accumulatedPausedMs ?? 0,
    resumeSegmentBreakPending: true,
  };
}

export function resumeTrackingState(
  state: TrackingState,
  nowMs: number,
): TrackingState {
  const pauseStartedMs = state.pausedAtMs ?? nowMs;
  const recordingSince = readClock();
  return {
    ...state,
    isTracking: true,
    isPaused: false,
    pausedAtMs: null,
    pausedWallMs: null,
    accumulatedPausedMs:
      (state.accumulatedPausedMs ?? 0) + Math.max(0, nowMs - pauseStartedMs),
    resumeSegmentBreakPending: true,
    lastCoord: null,
    lastAltitude: null,
    recordingSince,
    ...(state.startSlot && { startSlot: { ...state.startSlot, leg: recordingSince.wallMs } }),
  };
}

export function rideElapsedSeconds(
  state: TrackingState | null,
  wallStartMs: number | null,
  nowMs: number,
): number | undefined {
  if (
    wallStartMs == null ||
    !state?.activityId ||
    (!state.isTracking && !state.isPaused)
  ) {
    return undefined;
  }

  const endMs =
    state.isPaused && state.pausedAtMs != null ? state.pausedAtMs : nowMs;
  return Math.max(
    0,
    Math.floor((endMs - wallStartMs - (state.accumulatedPausedMs ?? 0)) / 1000),
  );
}

export function buildRouteCoordinates(points: GpsPoint[]): [number, number][] {
  return points.map((p) => [p.lon, p.lat]);
}

export function mergeRouteCoordinates(
  existing: [number, number][] | null | undefined,
  incoming: [number, number][],
): [number, number][] {
  if (!existing?.length) return incoming;
  if (!incoming.length) return existing;
  const merged = [...existing];
  const last = merged[merged.length - 1];
  const firstNew = incoming[0];
  const sameStart =
    last &&
    firstNew &&
    Math.abs(last[0] - firstNew[0]) < 1e-6 &&
    Math.abs(last[1] - firstNew[1]) < 1e-6;
  merged.push(...(sameStart ? incoming.slice(1) : incoming));
  return merged;
}

export function createClientBatchId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function isSessionPayload(v: unknown): v is PendingSessionPayload {
  if (!isRecord(v)) return false;
  const validId = (id: unknown) => Number.isSafeInteger(id) && (id as number) > 0;
  return typeof v.type === 'string' && v.type.length > 0 &&
    typeof v.start_time === 'string' && Number.isFinite(Date.parse(v.start_time)) &&
    Number.isFinite(v.created_at) && Number.isSafeInteger(v.attempts) && (v.attempts as number) >= 0 &&
    (v.owner_user_id == null || validId(v.owner_user_id)) &&
    (v.event_id == null || validId(v.event_id)) &&
    (v.client_request_id === undefined || (typeof v.client_request_id === 'string' && v.client_request_id.length > 0)) &&
    (v.handoff_pending === undefined || v.handoff_pending === true) &&
    (v.handoff_conflict === undefined || (v.handoff_conflict === true && validId(v.returned_activity_id))) &&
    (v.returned_activity_id === undefined || (v.handoff_pending === true && validId(v.returned_activity_id))) &&
    (v.handoff_blocked_ids === undefined || (Array.isArray(v.handoff_blocked_ids) &&
      v.handoff_blocked_ids.every(validId)));
}

function sameSessionRequest(a: PendingSessionPayload, b: PendingSessionPayload): boolean {
  return sameOwner(a.owner_user_id, b.owner_user_id) &&
    a.start_time === b.start_time && a.created_at === b.created_at &&
    a.type === b.type && (a.event_id ?? null) === (b.event_id ?? null) &&
    a.client_request_id === b.client_request_id;
}

/**
 * A returned session belongs to this exact slot only if the request, owner,
 * ride clock and current recording leg all agree. An acknowledged STOP leaves
 * activityId=null, but retains the binding until the slot is replaced.
 */
export function matchesStartSlot(storage: GpsStorageAdapter, state: TrackingState | null, intent: PendingSessionPayload): boolean {
  const b = state?.startSlot;
  if (!state || !b || intent.handoff_conflict || !intent.handoff_pending ||
      intent.returned_activity_id !== b.activityId || intent.handoff_blocked_ids?.includes(b.activityId) ||
      state.userId !== b.owner || !sameOwner(intent.owner_user_id, b.owner) ||
      !(state.activityId === b.activityId || (state.activityId === null && !state.isTracking && !state.isPaused)) ||
      b.rideStartMs !== Number(storage.getString('ride_wall_start_ms')) ||
      b.leg !== state.recordingSince?.wallMs || !sameSessionRequest(intent, {
        ...b, owner_user_id: b.owner, attempts: 0,
      })) return false;
  const end = readStopFinalization(storage, b.activityId);
  if (end.status === 'unknown') return false;
  if (end.status === 'ended') {
    return end.pending.owner_user_id === b.owner && (!end.pending.stop_scope ||
      (end.pending.stop_scope.ride === `${b.owner}.${b.rideStartMs}` && end.pending.stop_scope.leg === b.leg));
  }
  return true;
}

function readSessionSources(storage: GpsStorageAdapter): { queue: PendingSessionPayload[]; legacy?: PendingSessionPayload } {
  const queueRaw = storage.getString(GPS_STORAGE_KEYS.PENDING_SESSIONS);
  const legacyRaw = storage.getString(GPS_STORAGE_KEYS.PENDING_SESSION);
  const queue: unknown = queueRaw == null ? [] : JSON.parse(queueRaw);
  const legacy: unknown = legacyRaw == null ? undefined : JSON.parse(legacyRaw);
  if (!Array.isArray(queue) || !queue.every(isSessionPayload) ||
      new Set(queue.map((e) => e.owner_user_id ?? null)).size !== queue.length ||
      (legacy !== undefined && !isSessionPayload(legacy))) {
    throw new Error('Pending session storage is damaged');
  }
  const duplicate = legacy && queue.find((e) => sameOwner(e.owner_user_id, legacy.owner_user_id));
  if (duplicate && (!sameSessionRequest(duplicate, legacy) || duplicate.attempts !== legacy.attempts ||
      duplicate.handoff_pending !== legacy.handoff_pending ||
      duplicate.returned_activity_id !== legacy.returned_activity_id ||
      duplicate.handoff_conflict !== legacy.handoff_conflict ||
      JSON.stringify(duplicate.handoff_blocked_ids) !== JSON.stringify(legacy.handoff_blocked_ids))) {
    throw new Error('Pending session copies conflict');
  }
  const quarantineRaw = storage.getString(GPS_STORAGE_KEYS.PENDING_SESSION_QUARANTINE);
  const quarantine: unknown = quarantineRaw == null ? [] : JSON.parse(quarantineRaw);
  if (!Array.isArray(quarantine) || !quarantine.every((e) => isSessionPayload(e) && e.handoff_conflict === true) ||
      new Set(quarantine.map((e) => e.owner_user_id ?? null)).size !== quarantine.length) {
    throw new Error('Pending session quarantine is damaged');
  }
  for (const held of quarantine as PendingSessionPayload[]) {
    const index = queue.findIndex((e) => sameSessionRequest(e, held));
    if (index < 0 || (queue[index]!.returned_activity_id != null &&
        queue[index]!.returned_activity_id !== held.returned_activity_id)) {
      throw new Error('Pending session quarantine identity conflict');
    }
    queue[index] = { ...queue[index]!, returned_activity_id: held.returned_activity_id, handoff_conflict: true };
  }
  return { queue, legacy };
}

function sameOwner(a: number | null | undefined, b: number | null | undefined): boolean {
  return (a ?? null) === (b ?? null);
}

function writeSessionQueue(storage: GpsStorageAdapter, queue: PendingSessionPayload[]): void {
  if (queue.length === 0) storage.delete(GPS_STORAGE_KEYS.PENDING_SESSIONS);
  else storage.set(GPS_STORAGE_KEYS.PENDING_SESSIONS, JSON.stringify(queue));
}

/**
 * All unresolved session-create intents (one per owner). A legacy single-slot
 * intent is merged in WITHOUT an owner: it is never silently attributed to
 * whoever happens to be signed in; it is held and ignored by delivery.
 */
export function loadPendingSessions(storage: GpsStorageAdapter): PendingSessionPayload[] {
  const { queue, legacy } = readSessionSources(storage);
  if (!legacy) return queue;
  if (!queue.some((e) => sameOwner(e.owner_user_id, legacy.owner_user_id))) {
    queue.push(legacy);
    writeSessionQueue(storage, queue);
  }
  storage.delete(GPS_STORAGE_KEYS.PENDING_SESSION);
  return queue;
}

export function loadPendingSession(
  storage: GpsStorageAdapter,
  owner?: number | null,
): PendingSessionPayload | null {
  const queue = loadPendingSessions(storage);
  if (owner === undefined) return queue[0] ?? null;
  return queue.find((e) => sameOwner(e.owner_user_id, owner)) ?? null;
}

export function savePendingSession(
  storage: GpsStorageAdapter,
  payload: PendingSessionPayload,
): void {
  const queue = loadPendingSessions(storage);
  const i = queue.findIndex((e) => sameOwner(e.owner_user_id, payload.owner_user_id));
  if (!isSessionPayload(payload)) throw new Error('Pending session payload is damaged');
  if (i >= 0) {
    const current = queue[i]!;
    if (current.handoff_pending && !sameSessionRequest(current, payload)) {
      throw new Error('Pending session identity conflict');
    }
    if (current.handoff_conflict && (!payload.handoff_conflict || current.returned_activity_id !== payload.returned_activity_id)) {
      throw new Error('Pending session quarantine cannot be overwritten');
    }
    queue[i] = payload;
  } else queue.push(payload);
  writeSessionQueue(storage, queue);
}

/** A known collision must survive a refused queue write. Both writes use independent keys. */
export function quarantinePendingSession(storage: GpsStorageAdapter, payload: PendingSessionPayload): void {
  if (!isSessionPayload(payload) || !payload.handoff_conflict) throw new Error('Invalid quarantined session');
  try {
    savePendingSession(storage, payload);
  } catch (error) {
    const raw = storage.getString(GPS_STORAGE_KEYS.PENDING_SESSION_QUARANTINE);
    const queue: unknown = raw == null ? [] : JSON.parse(raw);
    if (!Array.isArray(queue) || !queue.every((e) => isSessionPayload(e) && e.handoff_conflict === true)) throw error;
    if (queue.some((e) => sameOwner(e.owner_user_id, payload.owner_user_id))) throw error;
    storage.set(GPS_STORAGE_KEYS.PENDING_SESSION_QUARANTINE, JSON.stringify([...queue, payload]));
    throw error;
  }
}

export function clearPendingSession(
  storage: GpsStorageAdapter,
  owner?: number | null,
): void {
  if (owner === undefined) {
    storage.delete(GPS_STORAGE_KEYS.PENDING_SESSION_QUARANTINE);
    storage.delete(GPS_STORAGE_KEYS.PENDING_SESSION);
    storage.delete(GPS_STORAGE_KEYS.PENDING_SESSIONS);
    return;
  }
  const queue = loadPendingSessions(storage);
  if (queue.some((e) => sameOwner(e.owner_user_id, owner) && e.handoff_conflict)) {
    throw new Error('Pending session quarantine cannot be cleared automatically');
  }
  writeSessionQueue(storage, queue.filter((e) => !sameOwner(e.owner_user_id, owner)));
}

/**
 * The stored intent of the same owner, only if it is still the very same
 * request. Two callers (launch recovery and a ride start) may await the same
 * create; whoever answers second must neither restore an intent the other one
 * already resolved nor clear a newer one.
 */
export function findSamePendingSession(
  storage: GpsStorageAdapter,
  intent: PendingSessionPayload,
): PendingSessionPayload | null {
  const stored = loadPendingSession(storage, intent.owner_user_id ?? null);
  return stored && sameSessionRequest(stored, intent)
    ? stored
    : null;
}

function isFinalizationPayload(v: unknown): v is PendingFinalizationPayload {
  if (!isRecord(v)) return false;
  return (
    Number.isSafeInteger(v.activity_id) && v.activity_id !== 0 &&
    Number.isFinite(v.distance_m) &&
    Number.isSafeInteger(v.attempts) &&
    (v.owner_user_id == null || Number.isSafeInteger(v.owner_user_id)) &&
    (v.end_time === undefined || (typeof v.end_time === 'string' && Number.isFinite(Date.parse(v.end_time)))) &&
    (v.ride_seconds === undefined || Number.isFinite(v.ride_seconds)) &&
    (v.elevation_gain_m === undefined || Number.isFinite(v.elevation_gain_m)) &&
    (v.stop_scope === undefined ||
      (isRecord(v.stop_scope) && typeof v.stop_scope.ride === 'string' && Number.isFinite(v.stop_scope.leg)))
  );
}

function readFinalizationSources(storage: GpsStorageAdapter): {
  queue: PendingFinalizationPayload[];
  legacy: PendingFinalizationPayload | null;
} {
  const queueRaw = storage.getString(GPS_STORAGE_KEYS.PENDING_FINALIZATIONS);
  const legacyRaw = storage.getString(GPS_STORAGE_KEYS.PENDING_FINALIZATION);
  const queue: unknown = queueRaw == null ? [] : JSON.parse(queueRaw);
  const legacy: unknown = legacyRaw == null ? undefined : JSON.parse(legacyRaw);
  if (!Array.isArray(queue) || !queue.every(isFinalizationPayload) ||
      new Set(queue.map((e) => e.activity_id)).size !== queue.length ||
      (legacy !== undefined && !isFinalizationPayload(legacy))) {
    throw new Error('Pending finalization storage is damaged');
  }
  const duplicate = legacy && queue.find((e) => e.activity_id === legacy.activity_id);
  // A crash between the migration write and legacy delete can leave two
  // copies. The migration may only have added the owner to the queued copy.
  if (duplicate && (
    (legacy.owner_user_id != null && legacy.owner_user_id !== duplicate.owner_user_id) ||
    legacy.distance_m !== duplicate.distance_m || legacy.attempts !== duplicate.attempts ||
    legacy.end_time !== duplicate.end_time || legacy.ride_seconds !== duplicate.ride_seconds ||
    legacy.elevation_gain_m !== duplicate.elevation_gain_m ||
    legacy.stop_scope?.ride !== duplicate.stop_scope?.ride || legacy.stop_scope?.leg !== duplicate.stop_scope?.leg
  )) {
    throw new Error('Pending finalization copies conflict');
  }
  return { queue, legacy: legacy ?? null };
}

/** A STOP decision must neither repair the queue nor infer absence from corrupt bytes. */
export function readStopFinalization(storage: GpsStorageAdapter, activityId?: number):
  | { status: 'ended'; pending: PendingFinalizationPayload }
  | { status: 'not-ended' | 'unknown' } {
  try {
    const { queue, legacy } = readFinalizationSources(storage);
    const pending = queue.find((e) => e.activity_id === activityId) ??
      (legacy?.activity_id === activityId ? legacy : null);
    return pending ? { status: 'ended', pending } : { status: 'not-ended' };
  } catch {
    return { status: 'unknown' };
  }
}

function writeFinalizationQueue(
  storage: GpsStorageAdapter,
  queue: PendingFinalizationPayload[],
): void {
  if (queue.length === 0) {
    storage.delete(GPS_STORAGE_KEYS.PENDING_FINALIZATIONS);
  } else {
    storage.set(GPS_STORAGE_KEYS.PENDING_FINALIZATIONS, JSON.stringify(queue));
  }
}

/**
 * All unconfirmed ride finalizations, oldest first. A record written by an
 * earlier app version in the single legacy slot is merged into the queue
 * (queue write first, legacy key deleted only afterwards) so an app update
 * between rides never loses it.
 */
export function loadPendingFinalizations(
  storage: GpsStorageAdapter,
): PendingFinalizationPayload[] {
  const { queue, legacy } = readFinalizationSources(storage);
  let changed = false;
  if (legacy && !queue.some((e) => e.activity_id === legacy.activity_id)) {
    queue.unshift(legacy);
    changed = true;
  }
  // Stamp the owner onto records from older versions while the facts it is
  // derived from (the ride's undelivered points, its tracking state) still
  // exist; delivery removes them. Underivable records stay unowned and held.
  for (const e of queue) {
    if (e.owner_user_id != null) continue;
    const owner = ownerOfFinalization(storage, e);
    if (owner != null) {
      e.owner_user_id = owner;
      changed = true;
    }
  }
  if (changed) writeFinalizationQueue(storage, queue);
  // Queue is durable first; only then is the legacy slot dropped.
  if (legacy) storage.delete(GPS_STORAGE_KEYS.PENDING_FINALIZATION);
  return queue;
}

/** The records `loadPendingFinalizations` returns, for a screen: nothing is written. */
export function peekPendingFinalizations(storage: GpsStorageAdapter): PendingFinalizationPayload[] {
  const { queue, legacy } = readFinalizationSources(storage);
  return legacy && !queue.some((e) => e.activity_id === legacy.activity_id)
    ? [legacy, ...queue]
    : queue;
}

export function loadPendingFinalization(
  storage: GpsStorageAdapter,
  activityId?: number,
): PendingFinalizationPayload | null {
  const queue = loadPendingFinalizations(storage);
  if (activityId == null) return queue[0] ?? null;
  return queue.find((e) => e.activity_id === activityId) ?? null;
}

/** Insert or replace the record for payload.activity_id; other rides are untouched. */
export function savePendingFinalization(
  storage: GpsStorageAdapter,
  payload: PendingFinalizationPayload,
): void {
  const queue = loadPendingFinalizations(storage);
  const i = queue.findIndex((e) => e.activity_id === payload.activity_id);
  if (i >= 0) queue[i] = payload;
  else queue.push(payload);
  writeFinalizationQueue(storage, queue);
}

/** Remove one ride's record. Call only after the server confirmed finalization. */
export function removePendingFinalization(
  storage: GpsStorageAdapter,
  activityId: number,
): void {
  // Do not lose evidence of a conflicting returned ID while a START response
  // is unresolved (including a refused response write or a process crash).
  // If this write fails, keep the old end; delivery can retry safely.
  if (activityId > 0) {
    for (const intent of loadPendingSessions(storage)) {
      if (!intent.handoff_pending || intent.returned_activity_id != null ||
          intent.handoff_blocked_ids?.includes(activityId)) continue;
      savePendingSession(storage, {
        ...intent, handoff_blocked_ids: [...(intent.handoff_blocked_ids ?? []), activityId],
      });
    }
  }
  const queue = loadPendingFinalizations(storage).filter((e) => e.activity_id !== activityId);
  writeFinalizationQueue(storage, queue);
}

export function clearPendingFinalization(storage: GpsStorageAdapter): void {
  storage.delete(GPS_STORAGE_KEYS.PENDING_FINALIZATION);
  storage.delete(GPS_STORAGE_KEYS.PENDING_FINALIZATIONS);
}

export function isRecoveryPending(storage: GpsStorageAdapter): boolean {
  return storage.getString(GPS_STORAGE_KEYS.RECOVERY_PENDING) === 'true';
}

export function setRecoveryPending(storage: GpsStorageAdapter, pending: boolean): void {
  if (pending) {
    storage.set(GPS_STORAGE_KEYS.RECOVERY_PENDING, 'true');
  } else {
    storage.delete(GPS_STORAGE_KEYS.RECOVERY_PENDING);
  }
}
