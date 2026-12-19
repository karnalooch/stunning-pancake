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

type RideNotificationModule = {
  /** `texts[i]` is shown once the last position is `afterMs[i]` old; Android watches that. */
  update(taskName: string, startedAtMs: number, afterMs: number[], texts: string[], show: boolean): void;
  clear(): void;
};

let shownAt: number | null = null;

const native = () => requireOptionalNativeModule<RideNotificationModule>('RideNotification');

/** A position was recorded. */
export function showRideNumbers(
  taskName: string,
  storage: GpsStorageAdapter,
  pausedMs: number,
  ride: { distanceM: number; speedMs: number | null },
): void {
  try {
    const module = native();
    if (!module) return;
    // Android counts the time from here, so the pauses move the start.
    const startedAtMs = parseInt(storage.getString('ride_wall_start_ms') ?? '', 10) + pausedMs;
    if (!Number.isFinite(startedAtMs)) return;
    const { t, locale } = useI18n.getState();
    const now = Date.now();
    const distance = formatKm(ride.distanceM, locale);
    const speed = ride.speedMs == null ? '—' : formatDecimal(Math.max(0, ride.speedMs) * 3.6, locale);
    const at = new Date(now);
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
      show,
    );
    if (show) shownAt = now;
  } catch {
    // The usual notification stays.
  }
}

/** Before the GPS service stops (pause, end of the ride). */
export function clearRideNumbers(): void {
  shownAt = null;
  try {
    native()?.clear();
  } catch {
    // Nothing to clear.
  }
}
