/**
 * Time, distance and speed in the notification of the GPS service, so they can be
 * read on the lock screen. Display only: nothing here may stop or delay recording.
 * Without the native module (iOS, an older build) the usual notification stays.
 */
import { requireOptionalNativeModule } from 'expo';
import { useI18n } from '../i18n/useI18n';
import { formatDecimal, formatKm } from '../utils/activityFormat';
import type { GpsStorageAdapter } from './gpsSyncStorage';

/** New numbers at most this often. */
const SHOW_EVERY_MS = 5_000;
/** Without a new position for this long the speed is not known any more. */
const SPEED_MAX_AGE_MS = 15_000;
const NO_POSITION_MS = 60_000;
/** Positions that tell how far the phone clock is from the GPS time. */
const CLOCK_POSITIONS = 5;
/** A larger age says that somebody has set the clock, not that the position is old. */
const AGE_LIMIT_MS = 10 * 60_000;

type RideNotificationModule = {
  /** `texts[i]` is shown once the last position is `afterMs[i]` old; Android watches that. */
  update(
    taskName: string,
    startedAtMs: number,
    afterMs: number[],
    texts: string[],
    positionAgeMs: number,
    show: boolean,
  ): void;
  clear(): void;
  /** Missing in a build older than #973. */
  rideSaved?(channel: string, title: string, text: string): void;
};

let shownAt: number | null = null;
/** Phone clock minus GPS time, at the arrival of the latest positions. */
let delays: number[] = [];
let lastGpsTimeMs: number | null = null;
/** An older position by more than this than the one before is not a late one. */
const CLOCK_SET_BACK_MS = 2_000;

const native = () => requireOptionalNativeModule<RideNotificationModule>('RideNotification');

/**
 * How old the position was when it arrived. The phone clock may be wrong or be set during
 * the ride, so the age is counted from the freshest of the latest positions; only the
 * first one has nothing to compare with but the clock itself.
 */
function positionAge(gpsTimeMs: number, now: number): number {
  const delay = now - gpsTimeMs;
  // Positions do not come back in time: this is a clock that was set back (#696), and what
  // came before says nothing about the new one. The position just arrived is the present.
  const wentBack = lastGpsTimeMs != null && gpsTimeMs < lastGpsTimeMs - CLOCK_SET_BACK_MS;
  lastGpsTimeMs = gpsTimeMs;
  if (wentBack) {
    delays = [delay];
    return 0;
  }
  const first = delays.length === 0;
  delays = [...delays, delay].slice(-CLOCK_POSITIONS);
  const age = first ? Math.max(0, delay) : delay - Math.min(...delays);
  if (age <= AGE_LIMIT_MS) return age;
  delays = [delay];
  // A first position from long ago or a wrong clock: nobody knows, so no speed.
  return first ? SPEED_MAX_AGE_MS : 0;
}

/** A position was recorded. */
export function showRideNumbers(
  taskName: string,
  storage: GpsStorageAdapter,
  pausedMs: number,
  ride: { distanceM: number; speedMs: number | null; gpsTimeMs: number },
): void {
  try {
    const module = native();
    if (!module) return;
    // Android counts the time from here, so the pauses move the start.
    const startedAtMs = parseInt(storage.getString('ride_wall_start_ms') ?? '', 10) + pausedMs;
    if (!Number.isFinite(startedAtMs)) return;
    const { t, locale } = useI18n.getState();
    const now = Date.now();
    const ageMs = positionAge(ride.gpsTimeMs, now);
    const distance = formatKm(ride.distanceM, locale);
    const speed = ride.speedMs == null ? '—' : formatDecimal(Math.max(0, ride.speedMs) * 3.6, locale);
    const at = new Date(now - ageMs);
    const time = [at.getHours(), at.getMinutes()].map((n) => String(n).padStart(2, '0')).join(':');
    // Also when somebody has set the phone clock back.
    const show = shownAt == null || Math.abs(now - shownAt) >= SHOW_EVERY_MS;
    module.update(
      taskName,
      startedAtMs,
      [0, SPEED_MAX_AGE_MS, NO_POSITION_MS],
      [
        `${distance} · ${speed} km/h`,
        `${distance} · — km/h`,
        `${t.rideNumbers.noPositionsSince.replace('{time}', time)} · ${distance}`,
      ],
      ageMs,
      show,
    );
    if (show) shownAt = now;
  } catch {
    // The usual notification stays.
  }
}

/**
 * The ride starts, or all positions received so far are stored (#973). From then on Android watches
 * by itself: positions handed over and not followed by this call for 20 s bring up one silent
 * notification, which the next call or `clearRideNumbers` takes away. It needs no JS for that.
 * Without the permission for notifications the rider sees nothing.
 */
export function noteRideSaved(): void {
  try {
    const { channel, title, body } = useI18n.getState().t.rideNotSaved;
    native()?.rideSaved?.(channel, title, body);
  } catch {
    // The ride is recorded, only not watched.
  }
}

/**
 * Before the GPS service stops (pause, end of the ride); it also ends the watching above. It waits, at most 300 ms, until the
 * native side shows nothing any more; stop the service right after it, with no `await` between.
 */
export function clearRideNumbers(): void {
  shownAt = null;
  try {
    native()?.clear();
  } catch {
    // Nothing to clear.
  }
}
