/**
 * The clock of a ride's own time (#772): its start, pauses, end and the seconds ridden.
 *
 * The phone clock can be set back during a ride (#696), by more than the ride is long: the
 * seconds ridden then came out 0 and the end before the start. The ride keeps an anchor at its
 * start (the phone clock and the monotonic one, `monotonicNowMs`), and its time is the start plus
 * what the monotonic clock counted since, but only when the phone clock is behind that. Where that clock cannot be trusted (another run of the
 * app without the native clock, a restart of the phone) the phone clock is used, as before.
 */
import { monotonicNowMs, monotonicIsBootBased } from './monotonicClock';
import type { GpsStorageAdapter } from './gpsSyncStorage';

const KEY = 'ride_clock_anchor';
/** Without the clock of the phone's boot, readings are valid only in the run of the app that took them. */
const RUN = `${Date.now()}-${Math.random()}`;

/** The two clocks differ by this much without anybody setting anything. */
const SET_BACK_TOLERANCE_MS = 2_000;

interface Anchor {
  wallMs: number;
  monoMs: number;
  run: string | null;
}

/** At the start of a ride (the same moment as `ride_wall_start_ms`). */
export function anchorRideClock(storage: GpsStorageAdapter, wallMs: number = Date.now()): void {
  const anchor: Anchor = { wallMs, monoMs: monotonicNowMs(), run: monotonicIsBootBased() ? null : RUN };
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

/** Now, on the ride's own clock: the start plus the time counted since, or the phone clock. */
export function rideNowMs(storage: GpsStorageAdapter | null | undefined, monoMs?: number): number {
  const wall = Date.now();
  const anchor = storage ? readAnchor(storage) : null;
  if (!anchor) return wall;
  if (anchor.run != null && anchor.run !== RUN) return wall;
  const mono = monoMs ?? monotonicNowMs();
  // Counted back: the phone restarted since the anchor, its readings say nothing.
  if (mono < anchor.monoMs) return wall;
  const counted = anchor.wallMs + (mono - anchor.monoMs);
  // Only a phone clock that went back is corrected. A clock that is ahead or about right is the
  // truth (the monotonic clock of a run without the native one stops while the phone sleeps).
  return wall >= counted - SET_BACK_TOLERANCE_MS ? wall : counted;
}
