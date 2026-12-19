import type { GpsQuality } from '../../../hooks/useGpsQuality';
import type { useI18n } from '../../../i18n/useI18n';
import type { ALPINE_STATUS_ICONS, AlpineIconName } from '../../../presentation/alpine/icons';

type Strings = ReturnType<typeof useI18n.getState>['t'];

/** Android calls the battery low from this level. */
const LOW_BATTERY_PCT = 15;

/** What the status bar can tell. */
export interface RideFacts {
  isPaused: boolean;
  isStopping: boolean;
  gps: GpsQuality | 'on' | 'searching' | 'none';
  /** Points really wait, as the voice and the button on this screen say (#501). */
  unsent: boolean;
  unsentPoints: number;
  batteryPct: number | null;
  clock: string;
}

export interface RideStatusItem {
  label: string;
  /** For a screen reader, when the label alone would not be clear. */
  spoken?: string;
  /** Needs attention: stands out by shape, icon and wording, not by colour alone. */
  problem?: keyof typeof ALPINE_STATUS_ICONS;
  icon?: AlpineIconName;
  chip?: boolean;
  /** A change of the problem is read aloud, unless the screen says it another way. */
  silent?: 'always' | 'problem';
}

type Build = (facts: RideFacts, t: Strings) => RideStatusItem | null;

function waiting(points: number, t: Strings): string {
  const { waitingOne, waitingFew, waitingMany, waitingEnd } = t.rideStatusAlpine;
  if (points < 1) return waitingEnd;
  const few = points % 10 >= 2 && points % 10 <= 4 && !(points % 100 >= 12 && points % 100 <= 14);
  return (points === 1 ? waitingOne : few ? waitingFew : waitingMany).replace('{n}', String(points));
}

const ITEMS = {
  recording: ({ isPaused, isStopping }, t) => ({
    label: isStopping ? t.ride.actions.alpineEnding : isPaused ? t.rideAlpine.paused : t.rideAlpine.recording,
    chip: true,
    silent: 'always',
  }),
  gps: ({ gps, isPaused, isStopping }, t) => {
    const copy = t.rideStatusAlpine;
    if (isPaused || isStopping) return null; // nothing is measured
    if (gps === 'none') return { label: copy.gpsNone, problem: 'alert' };
    if (gps === 'weak') return { label: copy.gpsWeak, problem: 'alert' };
    return { label: gps === 'good' ? copy.gpsGood : gps === 'on' ? t.rideAlpine.gpsOk : t.rideAlpine.gpsSearching };
  },
  sending: ({ unsent, unsentPoints, isStopping }, t) =>
    isStopping
      ? { label: t.appAlpine.sending }
      : unsent
        ? { label: waiting(unsentPoints, t), problem: 'offline', silent: 'problem' }
        : { label: t.rideStatusAlpine.sendingOk },
  battery: ({ batteryPct }, t) => {
    if (batteryPct == null) return { label: `${t.rideAlpine.battery} —` };
    const level = `${Math.round(batteryPct)}%`;
    return Math.round(batteryPct) <= LOW_BATTERY_PCT
      ? { label: `${t.rideStatusAlpine.batteryLow} ${level}`, problem: 'alert' }
      : { label: `${t.rideAlpine.battery} ${level}` };
  },
  clock: ({ clock }, t) => ({ label: clock, spoken: `${t.rideStatusAlpine.clock} ${clock}` }),
  // The app has no support for sensors yet, so nothing can be connected.
  bluetooth: (_facts, t) => ({
    label: t.rideStatusAlpine.noSensors,
    spoken: t.rideStatusAlpine.noSensorsSpoken,
    icon: 'ui-bluetooth',
  }),
} satisfies Record<string, Build>;

export type RideStatusId = keyof typeof ITEMS;

/** What the bar shows and in what order: the one place to change it. */
export const RIDE_STATUS_ORDER: readonly RideStatusId[] = [
  'recording',
  'gps',
  'sending',
  'battery',
  'clock',
  'bluetooth',
];

export function rideStatusItems(
  facts: RideFacts,
  t: Strings,
  order: readonly RideStatusId[] = RIDE_STATUS_ORDER,
): (RideStatusItem & { id: RideStatusId })[] {
  return order.flatMap((id) => {
    const item = (ITEMS[id] as Build)(facts, t);
    return item ? [{ id, ...item }] : [];
  });
}
