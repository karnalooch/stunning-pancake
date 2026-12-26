/**
 * The clock of a ride's own time (#772): its start, pauses, end and the seconds ridden.
 *
 * The phone clock can be set back during a ride (#696), by more than the ride is long: the
 * seconds ridden then came out 0 and the end before the start. The ride keeps an anchor at its
 * start (the phone clock and the monotonic one, `readMonotonic`) and a note of how far it was
 * counted since (`last`). Its time is what the monotonic clock counted, but only when the phone
 * clock is behind that.
 *
 * The clock of the phone's boot starts over when the phone restarts (#875). A reading lower than
 * the one in the note tells it: then all of it passed since the note. A restart after which the
 * phone already runs longer than that is not seen, and the time comes out too short. It never
 * comes out too long: what is counted is at most what really passed.
 */
import { readMonotonic, type MonotonicReading } from './monotonicClock';
import {
  loadTrackingState,
  peekPendingFinalizations,
  rideElapsedSeconds,
  type GpsStorageAdapter,
  type TrackingState,
} from './gpsSyncStorage';

const KEY = 'ride_clock_anchor';
/** Without the clock of the phone's boot, readings are valid only in the run of the app that took them. */
const RUN = `${Date.now()}-${Math.random()}`;

/** The two clocks differ by this much without anybody setting anything. */
const SET_BACK_TOLERANCE_MS = 2_000;

interface Reading {
  monoMs: number;
  /** The run of the app that read its own clock; null: the clock of the phone's boot. */
  run: string | null;
}

/** Version 0.3.19 reads `wallMs`, `monoMs` and `run`: they stay as they were at the start. */
interface Anchor extends Reading {
  wallMs: number;
  /** How far the ride was counted by the monotonic clock alone, and its reading then. */
  last?: Reading & { countedMs: number };
}

const asReading = ({ ms, sinceBoot }: MonotonicReading): Reading => ({ monoMs: ms, run: sinceBoot ? null : RUN });

/** At the start of a ride (the same moment as `ride_wall_start_ms`). */
export function anchorRideClock(storage: GpsStorageAdapter, wallMs: number = Date.now()): void {
  const anchor: Anchor = { wallMs, ...asReading(readMonotonic()) };
  storage.set(KEY, JSON.stringify(anchor));
}

function readAnchor(storage: GpsStorageAdapter): Anchor | null {
  try {
    const a = JSON.parse(storage.getString(KEY) ?? 'null') as Partial<Anchor> | null;
    return a && Number.isFinite(a.wallMs) && Number.isFinite(a.monoMs) ? (a as Anchor) : null;
  } catch {
    return null;
  }
}

/** The last note; the start of the ride when there is none or it is damaged. */
function lastNote(anchor: Anchor): NonNullable<Anchor['last']> {
  const { last, wallMs, monoMs, run } = anchor;
  const good =
    last != null &&
    Number.isFinite(last.monoMs) &&
    Number.isFinite(last.countedMs) &&
    last.countedMs >= wallMs &&
    (last.run === null || typeof last.run === 'string');
  return good ? last : { countedMs: wallMs, monoMs, run: run ?? null };
}

/** The ride counted by the monotonic clock alone, up to this reading: never more than really passed. */
function countedAt(anchor: Anchor, now: Reading): number {
  const last = lastNote(anchor);
  // Another clock, or one of another run of the app: nobody knows how much passed.
  if (now.run !== last.run) return last.countedMs;
  const passedMs = now.monoMs - last.monoMs;
  // Counted back: the phone restarted since the note, and runs for all of `monoMs`.
  return last.countedMs + Math.max(0, passedMs >= 0 ? passedMs : now.monoMs);
}

/**
 * Notes how far the ride is counted, so that a restart of the phone does not lose it. A ride of
 * version 0.3.18 has no anchor and gets no note. Never throws: the positions matter more.
 */
export function noteRideTime(storage: GpsStorageAdapter): void {
  try {
    const anchor = readAnchor(storage);
    if (!anchor) return;
    const now = asReading(readMonotonic());
    // The clock of the boot fails for a moment: the note waits for it, or that time would be lost.
    if (now.run !== null && lastNote(anchor).run === null) return;
    const last = { countedMs: countedAt(anchor, now), ...now };
    storage.set(KEY, JSON.stringify({ ...anchor, last } satisfies Anchor));
  } catch (error) {
    console.warn('[GPS] ride time not noted', error instanceof Error ? error.name : 'error');
  }
}

/**
 * The same for the ride in the slot, when it is still open: recorded or paused, without a STOP.
 * Also called as soon as a new process opens the store. A restart of the phone can be told only
 * until it runs for longer than it did at the last note, so this cannot wait for a position.
 */
export function noteOpenRideTime(storage: GpsStorageAdapter): void {
  try {
    const state = loadTrackingState(storage);
    if (!state?.activityId || !(state.isTracking || state.isPaused)) return;
    if (peekPendingFinalizations(storage).some((e) => e.activity_id === state.activityId)) return;
  } catch {
    return;
  }
  noteRideTime(storage);
}

/** Both clocks at the press of a button; the answer to it may have to wait for the store. */
export interface Press {
  wallMs: number;
  mono: MonotonicReading;
}

export const pressNow = (): Press => ({ wallMs: Date.now(), mono: readMonotonic() });

/**
 * Now, on the ride's own clock: the time counted since the start, or the phone clock. With `press`
 * it is the time of the press.
 */
export function rideNowMs(storage: GpsStorageAdapter | null | undefined, press?: Press): number {
  const wall = Date.now();
  const mono = readMonotonic();
  // A position may have been noted since the press. Compared with that note, the older reading would
  // look like a restart of the phone, so the clocks are compared now and only then taken back.
  const sincePressMs = press?.mono.sinceBoot === mono.sinceBoot ? Math.max(0, mono.ms - press.mono.ms) : 0;
  const anchor = storage ? readAnchor(storage) : null;
  const counted = anchor ? countedAt(anchor, asReading(mono)) : -Infinity;
  // Only a phone clock that went back is corrected. A clock that is ahead or about right is the
  // truth (the monotonic clock of a run without the native one stops while the phone sleeps).
  if (wall < counted - SET_BACK_TOLERANCE_MS) return counted - sincePressMs;
  if (!press) return wall;
  // What it showed at the press, unless somebody has set it since.
  const atPress = wall - sincePressMs;
  return Math.abs(press.wallMs - atPress) <= SET_BACK_TOLERANCE_MS ? press.wallMs : atPress;
}

/** The end of a ride as it is recorded and sent: never before its start (#875). */
export function rideEnd(
  state: TrackingState | null,
  wallStartMs: number | null,
  endMs: number,
): { end_time: string; ride_seconds: number | undefined } {
  const end = wallStartMs != null && wallStartMs > endMs ? wallStartMs : endMs;
  return { end_time: new Date(end).toISOString(), ride_seconds: rideElapsedSeconds(state, wallStartMs, end) };
}
