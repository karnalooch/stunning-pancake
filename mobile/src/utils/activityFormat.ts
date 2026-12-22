import type { useI18n } from '../i18n/useI18n';
import { formatDurationSeconds } from './activityMetrics';

type Strings = ReturnType<typeof useI18n.getState>['t'];
type Locale = ReturnType<typeof useI18n.getState>['locale'];

/** `12,4` in Polish, `12.4` in English. */
export function formatDecimal(value: number, locale: Locale, digits = 1): string {
  const text = value.toFixed(digits);
  return locale === 'pl' ? text.replace('.', ',') : text;
}

export function formatKm(meters: number | null | undefined, locale: Locale, digits = 1): string {
  return `${formatDecimal(Math.max(0, meters ?? 0) / 1000, locale, digits)} km`;
}

/** `01:02:00`; with `(może z pauzami)` when the server does not know the pauses of the ride. */
export function formatRideTime(
  ride: { duration: number | null; duration_without_pauses?: boolean },
  t: Strings,
): string {
  const time = formatDurationSeconds(ride.duration);
  return ride.duration == null || ride.duration_without_pauses ? time : `${time} ${t.rideTime.withPauses}`;
}

/**
 * `ok. 103` (the unit is apart) and `około 103 metrów`: GPS altitude gives no exact climb.
 * A dash and `brak danych` without a unit when it is not known.
 */
export function formatClimb(meters: number | null | undefined, t: Strings): { value: string; unit?: string; spoken: string } {
  const text = t.activityDetail.stats;
  if (typeof meters !== 'number' || !Number.isFinite(meters)) return { value: '—', spoken: text.noData };
  const m = String(Math.round(meters));
  return {
    value: text.about.replace('{m}', m),
    unit: text.elevationUnit,
    spoken: (m === '1' ? text.aboutOneSpoken : text.aboutSpoken).replace('{m}', m),
  };
}

/** `ok. 0,7 km bez zapisu`; null when nothing is known to be missing. */
export function formatRideGap(meters: number | null | undefined, locale: Locale, t: Strings): string | null {
  return meters && meters > 0 ? t.rideGap.length.replace('{km}', formatKm(meters, locale)) : null;
}

export function activityTypeLabel(type: string, t: Strings): string {
  if (type === 'BIKE') return t.training.bike;
  if (type === 'RUN') return t.training.run;
  if (type === 'WALK') return t.training.walk;
  return type;
}

export function formatActivityDate(value: string | null | undefined, locale: Locale): string {
  const date = new Date(value ?? '');
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(locale === 'pl' ? 'pl-PL' : 'en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** The server gives rides in no fixed order. A ride without a readable date goes last. */
export function newestFirst<T extends { start_time?: string | null }>(items: readonly T[]): T[] {
  const time = (item: T) => Date.parse(item.start_time ?? '') || 0;
  return [...items].sort((a, b) => time(b) - time(a));
}
