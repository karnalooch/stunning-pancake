import type { MobileCatalog, MobileLocale } from '../../../i18n/useI18n';
import { averageSpeedKmh } from '../../../presentation/alpine/rideFormat';
import { formatDecimal } from '../../../utils/activityFormat';
import { recordedSeconds } from '../../../utils/activityMetrics';

export const NO_VALUE = '—';
/** The average is shown from this much ride time and way on. */
const AVERAGE_AFTER_S = 60;
const AVERAGE_AFTER_KM = 0.2;

export interface RideFacts {
  isPaused: boolean;
  isStopping: boolean;
  gpsSignal: boolean;
  /** m/s */
  liveSpeed: number;
  liveDistanceKm: number;
  unrecordedKm: number;
  unrecordedS?: number;
  stoppedS: number;
  stoppedM: number;
  liveElapsedS: number;
  liveCoord: [number, number] | null;
}

/** What the ride screen says about the ride; "—" for everything that is not measured. */
export interface RideReading {
  /** Neither paused nor being ended. */
  measuring: boolean;
  /** There is a distance: after a restart it is known before the first new reading. */
  measured: boolean;
  elapsedS: number;
  speed: string;
  /** Read aloud after the label: the speed, or why there is none. */
  speedSpoken: string;
  distance: string;
  average: string;
  /** The phone did not record a part of the ride, so its average is not known. */
  noAverage: boolean;
}

export function rideReading(
  facts: RideFacts,
  { t, locale }: { t: MobileCatalog; locale: MobileLocale },
): RideReading {
  const { isPaused, isStopping, gpsSignal, liveSpeed, liveDistanceKm, unrecordedKm, liveElapsedS, liveCoord } = facts;
  const text = t.rideAlpine;
  const measured = liveCoord != null || liveDistanceKm > 0;
  // The ride time has the gap in it and the distance does not.
  const recordedS = recordedSeconds(liveElapsedS, unrecordedKm, facts.unrecordedS);
  const noAverage = unrecordedKm > 0 && recordedS == null;
  // Right after the start a few metres of GPS error make a false average (#701).
  const settled = recordedS != null && recordedS >= AVERAGE_AFTER_S && liveDistanceKm >= AVERAGE_AFTER_KM;
  const average =
    measured && settled
      ? averageSpeedKmh(Math.max(0, liveDistanceKm - facts.stoppedM / 1000), recordedS - facts.stoppedS)
      : null;
  const measuring = !isPaused && !isStopping;
  const searching = measuring && !gpsSignal;
  const speed =
    !measuring || searching || liveCoord == null ? NO_VALUE : formatDecimal(Math.max(0, liveSpeed) * 3.6, locale);
  // Written in the bar above; a second time here it would move the fields.
  const speedNote = isStopping ? null : isPaused ? text.pausedNote : searching ? text.waitingForGps : null;
  return {
    measuring,
    measured,
    elapsedS: liveElapsedS,
    speed,
    speedSpoken: [speed === NO_VALUE ? text.noReading : `${speed} km/h`, speedNote].filter(Boolean).join('. '),
    distance: measured ? formatDecimal(liveDistanceKm, locale) : NO_VALUE,
    average: average == null ? NO_VALUE : formatDecimal(average, locale),
    noAverage,
  };
}
