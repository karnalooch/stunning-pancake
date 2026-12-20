import type { GpsQuality } from '../../../hooks/useGpsQuality';
import type { useI18n } from '../../../i18n/useI18n';
import type { RideStatusIconName } from '../../../presentation/alpine/icons';

type Strings = ReturnType<typeof useI18n.getState>['t'];

/** Android calls the battery low from this level. */
const LOW_BATTERY_PCT = 15;
const HALF_BATTERY_PCT = 50;

/** What the status bar can tell. */
export interface RideFacts {
  isPaused: boolean;
  isStopping: boolean;
  gps: GpsQuality | 'on' | 'searching' | 'none';
  /** Something waits longer than usual. During a ride only this bar says it (#556). */
  unsent: boolean;
  unsentPoints: number;
  batteryPct: number | null;
  clock: string;
}

/**
 * Only one of these is written in words at a time, the first that is true: nothing is
 * recorded, then what spoils the rest of the ride, then what can wait (points are safe).
 */
export const RIDE_PROBLEM_ORDER = [
  'ending',
  'paused',
  'gpsNone',
  'batteryLow',
  'gpsWeak',
  'waiting',
  'gpsSearching',
] as const;
export type RideProblem = (typeof RIDE_PROBLEM_ORDER)[number];

export interface RideStatusItem {
  /** The full name for a screen reader: an icon alone says nothing to it. */
  spoken: string;
  icon?: RideStatusIconName;
  /** A value next to the icon, also when all is well. */
  text?: string;
  /** Needs attention: another shape of the icon, and these words when it comes first. */
  problem?: { kind: RideProblem; words: string; /** For a narrow screen. */ short?: string };
  /** Words without an alarm: it takes a moment after every start. */
  calm?: boolean;
  /** Stands back: there is nothing connected. */
  dim?: boolean;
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
  recording: ({ isPaused, isStopping }, t) => {
    const silent = 'always';
    if (isStopping) {
      const words = t.ride.actions.alpineEnding;
      return { spoken: words, icon: 'ride-ending', problem: { kind: 'ending', words }, silent };
    }
    if (isPaused) {
      const words = t.rideAlpine.paused;
      return { spoken: words, icon: 'ride-paused', problem: { kind: 'paused', words }, silent };
    }
    return { spoken: t.rideAlpine.recording, icon: 'ride-recording', silent };
  },
  gps: ({ gps, isPaused, isStopping }, t) => {
    const copy = t.rideStatusAlpine;
    if (isPaused || isStopping) return null; // nothing is measured
    if (gps === 'none') {
      return { spoken: copy.gpsNone, icon: 'gps-none', problem: { kind: 'gpsNone', words: copy.gpsNone } };
    }
    if (gps === 'weak') {
      return { spoken: copy.gpsWeak, icon: 'gps-weak', problem: { kind: 'gpsWeak', words: copy.gpsWeak } };
    }
    if (gps === 'searching') {
      const words = t.rideAlpine.gpsSearching;
      return { spoken: words, icon: 'gps-searching', problem: { kind: 'gpsSearching', words, short: copy.gpsSearchingShort }, calm: true, silent: 'problem' };
    }
    return { spoken: gps === 'good' ? copy.gpsGood : t.rideAlpine.gpsOk, icon: 'gps-good' };
  },
  sending: ({ unsent, unsentPoints, isStopping }, t) => {
    if (isStopping) return { spoken: t.appAlpine.sending, icon: 'send-busy' };
    if (!unsent) return { spoken: t.rideStatusAlpine.sendingOk, icon: 'send-ok' };
    const words = waiting(unsentPoints, t);
    const short = unsentPoints < 1 ? words : t.rideStatusAlpine.waitingShort.replace('{n}', String(unsentPoints));
    return { spoken: words, icon: 'send-waiting', problem: { kind: 'waiting', words, short }, silent: 'problem' };
  },
  // The app has no support for sensors yet, so nothing can be connected.
  bluetooth: (_facts, t) => ({ spoken: t.rideStatusAlpine.noSensorsSpoken, icon: 'bluetooth-none', dim: true }),
  battery: ({ batteryPct }, t) => {
    const { battery } = t.rideAlpine;
    if (batteryPct == null) return { spoken: `${battery} —`, icon: 'battery-unknown', text: '—' };
    const pct = Math.round(batteryPct);
    const text = `${pct}%`;
    if (pct <= LOW_BATTERY_PCT) {
      const words = `${t.rideStatusAlpine.batteryLow} ${text}`;
      return { spoken: words, icon: 'battery-low', text, problem: { kind: 'batteryLow', words } };
    }
    return { spoken: `${battery} ${text}`, icon: pct <= HALF_BATTERY_PCT ? 'battery-half' : 'battery-full', text };
  },
  clock: ({ clock }, t) => ({ spoken: `${t.rideStatusAlpine.clock} ${clock}`, text: clock }),
} satisfies Record<string, Build>;

export type RideStatusId = keyof typeof ITEMS;

/** What the bar shows and in what order: the one place to change it. */
export const RIDE_STATUS_ORDER: readonly RideStatusId[] = [
  'recording',
  'gps',
  'sending',
  'bluetooth',
  'battery',
  'clock',
];

export type RideStatusEntry = RideStatusItem & { id: RideStatusId };

export function rideStatusItems(
  facts: RideFacts,
  t: Strings,
  order: readonly RideStatusId[] = RIDE_STATUS_ORDER,
): RideStatusEntry[] {
  return order.flatMap((id) => {
    const item = (ITEMS[id] as Build)(facts, t);
    return item ? [{ id, ...item }] : [];
  });
}

/** The problem that gets the words. */
export function leadingProblem(items: readonly RideStatusEntry[]): RideStatusEntry | undefined {
  for (const kind of RIDE_PROBLEM_ORDER) {
    const found = items.find(({ problem }) => problem?.kind === kind);
    if (found) return found;
  }
  return undefined;
}
