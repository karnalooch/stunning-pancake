/**
 * The line of the ride for the map, made of the points the recording has stored (#964). The screen
 * reads its position with a timer, which stands behind a dark screen, so its own line has a gap
 * there; the location task goes on, and after each position it hands over (recordedPositions.ts) the
 * new points are taken from the store.
 *
 * It only reads the store, and the recording neither waits for it nor hears of its errors. The line
 * is kept in memory, for one ride of one account, and goes when the ride ends, when the account signs
 * out and when another one signs in. The log gets the names of errors only.
 */
import { AppState } from 'react-native';
import { onRecordedLineLeft, rideKey, showRecordedLine, type RecordedLine } from '../ride/recordedLine';
import { TRAIL_JUMP_M, beganWithRide, distanceM, trimTrail, type TrailPoint } from '../ride/rideTrail';
import { RIDE_MAP_ENABLED, RIDE_TRAIL_FROM_RECORDING } from '../ride/rideViews';
import { errorName } from './appError';
import { getGpsStorage } from './gpsEncryptedStorage';
import { getActiveGpsOwner, subscribeActiveGpsOwner } from './gpsOwner';
import {
  loadBuffer,
  loadCurrentStats,
  loadOutbox,
  loadPointSeqState,
  loadTrackingState,
  peekPendingFinalizations,
  type GpsPoint,
  type GpsStorageAdapter,
} from './gpsSyncStorage';
import { watchRecordedPositions, type RecordingRide } from './recordedPositions';
import { rideDistanceM } from './rideStartFix';

interface Kept extends RecordedLine {
  owner: number;
  id: number;
  sinceMs: number | null;
  /** The last number given to a point when the store was last read; null before that. */
  seq: number | undefined | null;
  /** The time of the last point taken, in seconds. */
  lastS: number;
  /** Something broke: no more of it in this ride. */
  failed: boolean;
}

/** A break shorter than this is no gap: the phone clock was set back, or the ride was resumed there. */
const SAME_PLACE_M = 50;

let kept: Kept | null = null;

const inFront = () => AppState.currentState === 'active';

/** Behind a dark screen nobody draws: the screen gets the whole line once, when it is back. */
function publish(): void {
  const next = kept && !kept.failed && kept.segments.length > 0 ? kept : null;
  if (next && !inFront()) return;
  try {
    showRecordedLine(next);
  } catch (error) {
    console.warn('[RIDE] line not shown', errorName(error));
  }
}

function forget(): void {
  kept = null;
  publish();
}

/**
 * The points of the ride later than the last one taken. Told by their time, not by their number: a
 * restart, and a store with damage, go on with other numbers, also of points already taken.
 */
function newPoints(storage: GpsStorageAdapter, { id, lastS, seq }: Kept): GpsPoint[] {
  const isNew = (point: GpsPoint) => point.activity_id === id && point.timestamp > lastS;
  const waiting = loadBuffer(storage).filter(isNew);
  // The queue may hold a whole ride without a network. It is read only when the buffer does not go on
  // from the last point taken: some were moved to the queue meanwhile, or this process is new.
  if (typeof seq === 'number' && waiting[0]?.seq === seq + 1) return waiting;
  const sending = loadOutbox(storage).flatMap((entry) => entry.points.filter(isNew));
  const byTime = new Map([...sending, ...waiting].map((point) => [point.timestamp, point]));
  return [...byTime.values()].sort((a, b) => a.timestamp - b.timestamp);
}

function add(line: Kept, points: GpsPoint[], resumed: boolean, storage: GpsStorageAdapter): void {
  const segments = [...line.segments];
  let open: TrailPoint[] | null = null;
  let afterPause = resumed;
  for (const point of points) {
    const place: TrailPoint = [point.lon, point.lat];
    const last = segments.at(-1)?.at(-1);
    const farM = last ? distanceM(last, place) : 0;
    if (!last || point.segment_break || farM > TRAIL_JUMP_M) {
      const pause = afterPause && point.segment_break;
      if (pause) afterPause = false;
      else if (last && farM > SAME_PLACE_M) line.gapped = true;
      segments.push((open = [place]));
      continue;
    }
    if (!open) segments[segments.length - 1] = open = [...segments.at(-1)!];
    open.push(place);
  }
  // Before the trim, which makes the line shorter: a whole ride may wait on the phone.
  if (line.segments.length === 0) line.fromStart = beganWithRide(segments, rideDistanceM(loadCurrentStats(storage)));
  line.segments = trimTrail(segments);
}

function onPositions(recordingRide: () => RecordingRide | null): void {
  const ride = recordingRide();
  const signedIn = getActiveGpsOwner();
  const storage = getGpsStorage();
  if (!ride || !storage || (signedIn !== null && signedIn !== ride.owner)) return;
  const key = rideKey(ride.owner, ride.id);
  if (kept?.ride !== key) {
    kept = {
      ride: key, owner: ride.owner, id: ride.id, sinceMs: ride.sinceMs, segments: [], gapped: false, fromStart: true,
      seq: null, lastS: -Infinity, failed: false,
    };
  }
  const line = kept;
  if (line.failed) return;
  try {
    const given = loadPointSeqState(storage)[String(ride.id)];
    // No point was stored since: a position may be left out by the filter.
    if (given === line.seq) return;
    const points = newPoints(storage, line);
    line.seq = given;
    if (points.length > 0) {
      add(line, points, line.sinceMs !== ride.sinceMs, storage);
      line.lastS = points.at(-1)!.timestamp;
      line.sinceMs = ride.sinceMs;
    }
  } catch (error) {
    line.failed = true;
    line.segments = [];
    console.warn('[RIDE] line of the recording', errorName(error));
  }
  publish();
}

/** The line goes with its ride: after STOP nothing of it stays in memory. A paused ride goes on. */
function forgetEnded(): void {
  if (!kept) return;
  try {
    const { id } = kept;
    const storage = getGpsStorage();
    const state = storage && loadTrackingState(storage);
    const open =
      storage && state?.activityId === id && (state.isTracking || state.isPaused) &&
      !peekPendingFinalizations(storage).some((ended) => ended.activity_id === id);
    if (!open) forget();
  } catch (error) {
    // Not known whether it goes on. The next ride or account takes the place of this one anyway.
    console.warn('[RIDE] line of an ended ride', errorName(error));
  }
}

function start(): void {
  // A session that ended (`locked`) is no sign-out: the same rider comes back to the same ride.
  subscribeActiveGpsOwner((owner, _previous, change) => {
    if (change === 'signed-out' || (change === 'signed-in' && kept?.owner !== owner)) forget();
  });
  AppState.addEventListener('change', () => {
    forgetEnded();
    publish();
  });
  onRecordedLineLeft(forgetEnded);
  watchRecordedPositions(onPositions);
}

if (RIDE_MAP_ENABLED && RIDE_TRAIL_FROM_RECORDING) {
  try {
    start();
  } catch (error) {
    console.warn('[RIDE] line of the recording not started', errorName(error));
  }
}
