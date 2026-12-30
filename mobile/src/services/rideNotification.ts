/**
 * Time, distance and speed in the notification of the GPS service, so they can be
 * read on the lock screen. Display only: nothing here may stop or delay recording.
 * Without the native module (iOS, an older build) the usual notification stays.
 */
import { requireOptionalNativeModule } from 'expo';
import type { LocationObject } from 'expo-location';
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

/** A delivery of positions that Android kept because JS was not done with it. */
export interface WaitingDelivery {
  number: number;
  /** Only its number is left: it was not accepted, is damaged, or JS has died with it twice. */
  lost?: boolean;
  /** When it came: by the clock of the phone's boot, and by the phone clock. */
  cameMs: number;
  cameWallMs: number;
  locations: Pick<LocationObject, 'coords' | 'timestamp'>[];
}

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
  watchSaving?(leg: string, ride: string, channel: string, title: string, text: string): void;
  deliverySaved?(leg: string, delivery: number): void;
  takeDelivery?(ride: string, leg: string, after: number, before: number): WaitingDelivery | null;
  putBackDelivery?(ride: string, leg: string, delivery: number): void;
  takeReload?(ride: string): boolean;
  reviveWithoutScreen?(ride: string): boolean;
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
 * One stretch of recording, for the watching below: the moment of its start or resume. It stays the
 * same when the ride gets its number from the server, and another ride or account has another one.
 */
const legOf = (sinceMs: number | null | undefined) => String(sinceMs ?? 0);

/**
 * The recording starts or is resumed (#973). From then on Android watches by itself: a delivery of
 * positions that `noteDeliverySaved` does not name within 20 s brings up one silent notification.
 * It goes when the saving goes on, and with `clearRideNumbers`. It needs no JS for that. Without the
 * permission for notifications the rider sees nothing. Called again for the same stretch it changes
 * nothing. `ride` is `RecordingRide.key`.
 */
export function watchRideSaving(sinceMs: number | null | undefined, ride: string): void {
  try {
    const { channel, title, body } = useI18n.getState().t.rideNotSaved;
    native()?.watchSaving?.(legOf(sinceMs), ride, channel, title, body);
  } catch {
    // The ride is recorded, only not watched.
  }
}

/** The positions of this one delivery are stored; `delivery` is the number Android gave it. */
export function noteDeliverySaved(sinceMs: number | null | undefined, delivery: unknown): void {
  if (typeof delivery !== 'number') return;
  try {
    native()?.deliverySaved?.(legOf(sinceMs), delivery);
  } catch {
    // Android then says that the ride is not being saved, although it is.
  }
}

/** Android has waiting deliveries and cannot read them now. They stay where they are. */
export class WaitingUnreadableError extends Error {
  override name = 'WaitingUnreadableError';
}

/**
 * The oldest delivery that Android still keeps of this stretch, with a number between the two. Null:
 * there is none, or the build is older. The same one comes again until `noteDeliverySaved`. Throws
 * `WaitingUnreadableError`.
 */
export function takeWaitingDelivery(
  sinceMs: number | null | undefined,
  ride: string,
  after: number,
  before: number,
): WaitingDelivery | null {
  try {
    return native()?.takeDelivery?.(ride, legOf(sinceMs), after, before) ?? null;
  } catch {
    throw new WaitingUnreadableError();
  }
}

/** It could not be stored, and that is not the fault of this delivery. */
export function putBackDelivery(sinceMs: number | null | undefined, ride: string, delivery: number): void {
  try {
    native()?.putBackDelivery?.(ride, legOf(sinceMs), delivery);
  } catch {
    // It only counts as taken once more.
  }
}

/**
 * May JS be started anew in this ride after a fatal error (#973)? Android counts it, for the whole
 * phone and also for the starts it makes by itself: at most once in 10 minutes and three times in a
 * ride. True only when that is stored already.
 */
export function takeReload(ride: string): boolean {
  try {
    return native()?.takeReload?.(ride) === true;
  } catch {
    return false;
  }
}

/** The reload was refused for want of a screen: Android starts JS anew. False: it does not. */
export function reviveWithoutScreen(ride: string): boolean {
  try {
    return native()?.reviveWithoutScreen?.(ride) === true;
  } catch {
    return false;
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
