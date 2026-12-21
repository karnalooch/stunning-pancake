/**
 * GPS pre-append quality filters (ADR 011 mobile-side guarantees).
 */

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
  backRun?: BackRunPoint[];
  /** The last recorded point: when it was recorded by the clock nobody can set, and in which process. */
  lastAcceptedAt?: { perfMs: number; process: string };
  /** The size of the set-back the last recorded point came after; absent for any other point. */
  backS?: number;
}

export interface BackRunPoint {
  timestamp: number;
  lat: number;
  lon: number;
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
  /** Set when this very point is the first one after the clock was set back: how far, in seconds. */
  backS?: number;
  /** The time since the previous point is measured, not guessed (the same run of the app). */
  elapsedKnown?: boolean;
}

/**
 * The time a position is recorded with. The phone gives a position the time of its
 * clock, and that can be set back: then nothing is recorded until it catches up, and
 * what is recorded later would come before points already stored (#696).
 *
 * One old position is a stale one and is dropped as before. Several in a row that go on
 * in order are a clock that was set back: from them on every position gets the time
 * shifted so that it follows the last recorded one by as long as really passed, measured
 * by the clock nobody can set. The first position of those is recorded; the ones before
 * it are not. Changes the filter state.
 */
export function timeForPoint(
  point: Pick<GpsPoint, 'timestamp' | 'lat' | 'lon' | 'accuracy_m'>,
  state: GpsFilterState,
  profile: GpsFilterProfile = DEFAULT_GPS_FILTER_PROFILE,
  perfMs: number = performance.now(),
): PointTiming {
  const timestamp = point.timestamp + (state.timeShiftS ?? 0);
  const prev = state.lastAccepted;
  if (!prev || point.accuracy_m > profile.maxAccuracyM) return { timestamp };
  if (timestamp > prev.timestamp - profile.clockSkewS) {
    state.backRun = undefined;
    return { timestamp };
  }

  const before = state.backRun?.at(-1);
  const goesOn =
    before != null &&
    timestamp - before.timestamp >= profile.minTimeDeltaS &&
    (haversineM(before.lat, before.lon, point.lat, point.lon) / (timestamp - before.timestamp)) * 3.6 <=
      profile.maxSpeedKmh;
  const run = [...(goesOn ? state.backRun! : []), { timestamp, lat: point.lat, lon: point.lon }];
  if (run.length < profile.clockBackRun) {
    state.backRun = run;
    return { timestamp };
  }

  const same = state.lastAcceptedAt?.process === PROCESS;
  // After a restart nothing measures it: a second is all that is known.
  const elapsedS = same ? Math.max(1, (perfMs - state.lastAcceptedAt!.perfMs) / 1000) : 1;
  const recorded = prev.timestamp + elapsedS;
  state.timeShiftS = (state.timeShiftS ?? 0) + recorded - timestamp;
  state.backRun = undefined;
  return { timestamp: recorded, backS: prev.timestamp - timestamp, elapsedKnown: same };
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
  state.lastAcceptedAt = { perfMs: performance.now(), process: PROCESS };
  state.segmentBreak = result.segmentBreak ?? false;
  state.backS = timing?.backS;
  return true;
}
