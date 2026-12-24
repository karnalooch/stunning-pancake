/**
 * GPS pre-append quality filters (ADR 011 mobile-side guarantees).
 */

import { monotonicNowMs } from './monotonicClock';
import type { GpsPoint } from './gpsSyncStorage';

export interface GpsFilterProfile {
  maxAccuracyM: number;
  maxSpeedKmh: number;
  maxJumpM: number;
  minTimeDeltaS: number;
  /** Without a point for longer than this, and moved: the recording had a gap. */
  gapBreakS: number;
  gapMinMoveM: number;
  stationaryRadiusM: number;
  stationaryMinDeltaS: number;
  clockSkewS: number;
  /** This many positions in a row that go on in order, all older than the last recorded: the clock was set back (#696). */
  clockBackRun: number;
}

export const DEFAULT_GPS_FILTER_PROFILE: GpsFilterProfile = {
  maxAccuracyM: 80,
  maxSpeedKmh: 120,
  maxJumpM: 400,
  minTimeDeltaS: 0.05,
  gapBreakS: 90,
  gapMinMoveM: 50,
  stationaryRadiusM: 8,
  stationaryMinDeltaS: 15,
  clockSkewS: 2,
  clockBackRun: 3,
};

export interface GpsFilterState {
  lastAccepted: GpsPoint | null;
  lastAcceptedTime: number;
  /** The last accepted point came after a gap in the recording. */
  segmentBreak: boolean;
  droppedCount: number;
  /**
   * Added to the time of every position since the phone clock was set back, so that the
   * times of the ride keep rising (the server sorts the route by them) (#696).
   */
  timeShiftS?: number;
  /** Older positions that go on in order; one of them alone is a stale position and is dropped. */
  backRun?: BackRun;
  /**
   * The last recorded point: when it was processed by the clock nobody can set, in which
   * process, and how late it was then by the phone clock (absent when that is not known).
   */
  lastAcceptedAt?: { perfMs: number; process: string; delayMs?: number };
  /** Raw times and places of the latest recorded positions: a repeated one is not a new one. */
  recent?: RecentPosition[];
  /**
   * After a pause: the time of the last point before it. The ride goes on after it
   * whatever the clock did meanwhile, and nothing is counted from there (#696).
   */
  floorS?: number;
  /** The size of the set-back the last recorded point came after; absent for any other point. */
  backS?: number;
}

export interface BackRunPoint {
  timestamp: number;
  raw: number;
  lat: number;
  lon: number;
  perfMs: number;
}

/**
 * One delivery of positions to the app: a batch that comes at once. What tells a clock set
 * back from a late batch is how the deliveries follow one another in real time.
 */
export interface PointDelivery {
  id: number;
  /** The time of the newest position in it, by the phone clock, in seconds. */
  newestRaw: number;
  /** When it was processed, by the clock nobody can set. */
  perfMs: number;
}

/** Old positions that go on in order, and the deliveries they came in. */
export interface BackRun {
  /** Positions in the run, and deliveries they came in. */
  count: number;
  deliveries: number;
  /** When the first delivery of the run was processed. */
  firstPerfMs: number;
  lastDeliveryId?: number;
  lastDelivery: { newestRaw: number; perfMs: number };
  last: BackRunPoint;
}

export interface RecentPosition {
  raw: number;
  lat: number;
  lon: number;
}

const RECENT_POSITIONS = 20;
/** The same time and a place this close: the same position delivered again. */
const REPEAT_WITHIN_M = 5;
/** A run must last this long by the clock nobody can set: a batch is delivered at once. */
const RUN_MIN_REAL_MS = 1_000;
/** A position in a batch is older than the batch by at most this much. */
const MAX_AGE_IN_BATCH_MS = 10 * 60_000;
/** Raw time and real time of a run may differ by this much, or by half of it. */
const RUN_TOLERANCE_MS = 2_000;
/** A point that was late by more than this when processed tells nothing about the time that passed. */
const KNOWN_DELAY_MAX_MS = 3_000;

/**
 * The state to record a held position (a first one, #561) afresh: whatever came after it
 * is forgotten, but the shift of time stays, as the held position has its raw time.
 */
export function gpsFilterStateForHeld(state: GpsFilterState): GpsFilterState {
  return { ...createGpsFilterState(), timeShiftS: state.timeShiftS, floorS: state.floorS };
}

/**
 * The state for the first position after a pause: nothing is compared with the point
 * before it, but the shift of time and the time of that point are kept (#696).
 */
export function gpsFilterStateAfterPause(state: GpsFilterState): GpsFilterState {
  return {
    ...createGpsFilterState(),
    timeShiftS: state.timeShiftS,
    floorS: state.lastAccepted?.timestamp ?? state.floorS,
    recent: state.recent,
    backS: undefined,
  };
}

/** Tells one run of the app from another: the monotonic clock begins anew with each. */
const PROCESS = `${Date.now()}-${Math.random()}`;

export function createGpsFilterState(): GpsFilterState {
  return {
    lastAccepted: null,
    lastAcceptedTime: 0,
    segmentBreak: false,
    droppedCount: 0,
  };
}

export function haversineM(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Was the way between two neighbouring points left without a recording?
 *
 * Time alone does not tell: the phone reports a position only after some metres,
 * so a rider who stands is silent for any time. But the first point after standing
 * is near the last one, at most the reporting distance and the error of both away.
 */
export function isRecordingGap(
  prev: Pick<GpsPoint, 'lat' | 'lon' | 'accuracy_m' | 'timestamp'>,
  point: Pick<GpsPoint, 'lat' | 'lon' | 'accuracy_m' | 'timestamp'>,
  profile: GpsFilterProfile = DEFAULT_GPS_FILTER_PROFILE,
): boolean {
  return (
    point.timestamp - prev.timestamp > profile.gapBreakS &&
    haversineM(prev.lat, prev.lon, point.lat, point.lon) >
      profile.gapMinMoveM + prev.accuracy_m + point.accuracy_m
  );
}

/**
 * The way between two points that is more than the error of both: not a standing rider.
 */
export function movedBeyondError(
  prev: Pick<GpsPoint, 'lat' | 'lon' | 'accuracy_m'>,
  point: Pick<GpsPoint, 'lat' | 'lon' | 'accuracy_m'>,
  profile: GpsFilterProfile = DEFAULT_GPS_FILTER_PROFILE,
): boolean {
  return (
    haversineM(prev.lat, prev.lon, point.lat, point.lon) >
    profile.gapMinMoveM + prev.accuracy_m + point.accuracy_m
  );
}

export interface PointTiming {
  /** The time the point is recorded with. */
  timestamp: number;
  /** The time the phone gave it, without any shift. */
  raw: number;
  /** How late it was by the phone clock when processed, in ms (only a clock that was not set says). */
  delayMs?: number;
  /** Set when this very point is the first one after the clock was set back: how far, in seconds. */
  backS?: number;
  /** The time since the previous point is measured, not guessed. */
  elapsedKnown?: boolean;
  /** When the position was taken by the clock nobody can set: its delivery's time less its age in it. */
  capturePerfMs: number;
}

/**
 * The time a position is recorded with. The phone gives a position the time of its
 * clock, and that can be set back: then nothing is recorded until it catches up, and
 * what is recorded later would come before points already stored (#696).
 *
 * One old position is a stale one and is dropped as before; so is a position delivered
 * again, and so is a late batch of positions after a newer one: they come all at once,
 * while a clock that was set back goes on in real time. Only positions that go on in
 * order and last as long by the clock nobody can set as by their own times are a clock
 * set back: from them on every position gets the time shifted so that it follows the
 * last recorded one by as long as really passed. The first position of those is
 * recorded; the ones before it are not. Changes the filter state.
 */
export function timeForPoint(
  point: Pick<GpsPoint, 'timestamp' | 'lat' | 'lon' | 'accuracy_m'>,
  state: GpsFilterState,
  profile: GpsFilterProfile = DEFAULT_GPS_FILTER_PROFILE,
  perfMs: number = monotonicNowMs(),
  nowMs: number = Date.now(),
  delivery?: PointDelivery,
): PointTiming {
  const raw = point.timestamp;
  const timestamp = raw + (state.timeShiftS ?? 0);
  // A position of a batch is older than the batch is processed by as much as it is older than
  // the newest one of it. Alone, a position is its own delivery.
  const newestRaw = Math.max(delivery?.newestRaw ?? raw, raw);
  const ageInBatchMs = Math.min((newestRaw - raw) * 1000, MAX_AGE_IN_BATCH_MS);
  const capturePerfMs = perfMs - ageInBatchMs;
  const delayMs = nowMs - newestRaw * 1000;
  const here0 = { timestamp, raw, capturePerfMs };
  const prev = state.lastAccepted;
  if (point.accuracy_m > profile.maxAccuracyM) return here0;

  if (!prev) {
    // After a pause the ride goes on after the point before it, also when the clock
    // was set back meanwhile: nothing is counted from there, so one second is enough.
    if (state.floorS !== undefined && timestamp <= state.floorS) {
      const recorded = state.floorS + 1;
      state.timeShiftS = (state.timeShiftS ?? 0) + recorded - timestamp;
      return { ...here0, timestamp: recorded, backS: state.floorS - timestamp, elapsedKnown: false };
    }
    return { ...here0, delayMs };
  }
  if (timestamp > prev.timestamp - profile.clockSkewS) {
    state.backRun = undefined;
    return { ...here0, delayMs };
  }
  // Delivered again: it is not a new position, whatever the clock says.
  const again = state.recent?.some(
    (p) => p.raw === raw && haversineM(p.lat, p.lon, point.lat, point.lon) <= REPEAT_WITHIN_M,
  );
  if (again) return here0;

  const here: BackRunPoint = { timestamp, raw, lat: point.lat, lon: point.lon, perfMs };
  const deliveryId = delivery?.id;
  const thisDelivery = { newestRaw, perfMs: delivery?.perfMs ?? perfMs };
  const fresh = (): BackRun => ({
    count: 1,
    deliveries: 1,
    firstPerfMs: thisDelivery.perfMs,
    lastDeliveryId: deliveryId,
    lastDelivery: thisDelivery,
    last: here,
  });
  const run = Array.isArray(state.backRun) ? undefined : state.backRun;
  const before = run?.last;
  const goesOn =
    run != null &&
    before != null &&
    timestamp - before.timestamp >= profile.minTimeDeltaS &&
    (haversineM(before.lat, before.lon, point.lat, point.lon) / (timestamp - before.timestamp)) * 3.6 <=
      profile.maxSpeedKmh;
  if (!goesOn) {
    state.backRun = fresh();
    return { ...here0 };
  }
  const next: BackRun = { ...run!, count: run!.count + 1, last: here };
  // Alone a position is its own delivery.
  if (deliveryId === undefined || deliveryId !== run!.lastDeliveryId) {
    // A new delivery must go on from the one before it in real time: its newest position
    // is newer by as long as passed between the two, whatever the sizes of the batches.
    const realMs = thisDelivery.perfMs - run!.lastDelivery.perfMs;
    const ownMs = (newestRaw - run!.lastDelivery.newestRaw) * 1000;
    if (Math.abs(ownMs - realMs) > Math.max(RUN_TOLERANCE_MS, realMs / 2)) {
      state.backRun = fresh();
      return { ...here0 };
    }
    next.deliveries += 1;
    next.lastDeliveryId = deliveryId;
    next.lastDelivery = thisDelivery;
  }
  state.backRun = next;
  // A run that has not lasted yet by the clock nobody can set is a late batch. One delivery
  // never lasts: its time is the time it began, however long it is processed (#774, U3).
  if (next.count < profile.clockBackRun || thisDelivery.perfMs - next.firstPerfMs < RUN_MIN_REAL_MS) {
    return { ...here0 };
  }

  const last = state.lastAcceptedAt;
  // The gap is counted from when the last point was taken; that says how long it was
  // only when it was not delivered late, and in the same run of the app.
  const known =
    last?.process === PROCESS && last.delayMs !== undefined && Math.abs(last.delayMs) <= KNOWN_DELAY_MAX_MS;
  const elapsedS = known ? Math.max(1, (capturePerfMs - last!.perfMs) / 1000) : 1;
  const recorded = prev.timestamp + elapsedS;
  state.timeShiftS = (state.timeShiftS ?? 0) + recorded - timestamp;
  state.backRun = undefined;
  return { ...here0, timestamp: recorded, backS: prev.timestamp - timestamp, elapsedKnown: known };
}

export type GpsFilterRejectReason =
  | 'accuracy'
  | 'monotonic_time'
  | 'max_speed'
  | 'jump'
  | 'stationary_dup';

export interface GpsFilterResult {
  accept: boolean;
  reason?: GpsFilterRejectReason;
  segmentBreak?: boolean;
}

export function evaluateGpsPoint(
  point: GpsPoint,
  state: GpsFilterState,
  profile: GpsFilterProfile = DEFAULT_GPS_FILTER_PROFILE,
  afterClockBack = false,
): GpsFilterResult {
  const prev = state.lastAccepted;
  if (point.accuracy_m > profile.maxAccuracyM) {
    state.droppedCount += 1;
    return { accept: false, reason: 'accuracy' };
  }

  if (!prev) {
    return { accept: true, segmentBreak: false };
  }

  // Nobody knows the way in the time that was lost: it is a gap, not a speed.
  if (afterClockBack) return { accept: true, segmentBreak: true };

  const dt = point.timestamp - prev.timestamp;
  if (point.timestamp <= prev.timestamp - profile.clockSkewS) {
    state.droppedCount += 1;
    return { accept: false, reason: 'monotonic_time' };
  }
  if (dt < profile.minTimeDeltaS) {
    state.droppedCount += 1;
    return { accept: false, reason: 'monotonic_time' };
  }

  const distM = haversineM(prev.lat, prev.lon, point.lat, point.lon);

  if (dt >= profile.minTimeDeltaS) {
    const speedKmh = (distM / dt) * 3.6;
    if (speedKmh > profile.maxSpeedKmh) {
      state.droppedCount += 1;
      return { accept: false, reason: 'max_speed' };
    }
    if (
      distM > profile.maxJumpM &&
      (point.accuracy_m > profile.maxAccuracyM * 0.5 ||
        speedKmh > profile.maxSpeedKmh * 0.8)
    ) {
      state.droppedCount += 1;
      return { accept: false, reason: 'jump' };
    }
  }

  const speedMs = point.speed_ms ?? 0;
  if (
    Math.abs(speedMs) < 0.5 &&
    distM < profile.stationaryRadiusM &&
    dt < profile.stationaryMinDeltaS
  ) {
    state.droppedCount += 1;
    return { accept: false, reason: 'stationary_dup' };
  }

  return { accept: true, segmentBreak: isRecordingGap(prev, point, profile) };
}

/** Would the filter refuse `point` after `prev` because nobody rides that far in that time? */
export function isTooFast(
  prev: Pick<GpsPoint, 'lat' | 'lon' | 'accuracy_m' | 'timestamp'>,
  point: Pick<GpsPoint, 'lat' | 'lon' | 'accuracy_m' | 'timestamp'>,
): boolean {
  const { reason } = evaluateGpsPoint(point as GpsPoint, { ...createGpsFilterState(), lastAccepted: prev as GpsPoint });
  return reason === 'max_speed' || reason === 'jump';
}

export function acceptGpsPoint(
  point: GpsPoint,
  state: GpsFilterState,
  profile?: GpsFilterProfile,
  timing?: PointTiming,
): boolean {
  const result = evaluateGpsPoint(point, state, profile, timing?.backS !== undefined);
  if (!result.accept) return false;
  state.lastAccepted = point;
  state.lastAcceptedTime = point.timestamp;
  state.lastAcceptedAt = {
    perfMs: timing?.capturePerfMs ?? monotonicNowMs(),
    process: PROCESS,
    delayMs: timing?.delayMs,
  };
  state.segmentBreak = result.segmentBreak ?? false;
  state.backS = timing?.backS;
  state.floorS = undefined;
  state.recent = [
    ...(state.recent ?? []),
    { raw: timing?.raw ?? point.timestamp - (state.timeShiftS ?? 0), lat: point.lat, lon: point.lon },
  ].slice(-RECENT_POSITIONS);
  return true;
}
