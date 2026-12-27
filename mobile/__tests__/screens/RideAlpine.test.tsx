/** New ride screen with its pause (#424 PR-10): true facts only, the same cues and testIDs as the old one. */
import React from 'react';
import { AccessibilityInfo, AppState, StyleSheet, Text } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

let mockWindow = { width: 390, height: 844, scale: 3, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View };
});
// The map field of the grid asks whether its screen is in front; there is no navigator here.
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: jest.fn() }), useIsFocused: () => true }));
jest.mock('../../src/theme/useAlpineFonts', () => ({ useAlpineFonts: () => undefined }));
jest.mock('../../src/hooks/useBatteryPct', () => ({ useBatteryPct: () => 81.6 }));
jest.mock('../../src/hooks/useWhileShown', () => ({ useWhileShown: () => undefined }));
jest.mock('../../src/hooks/useGpsQuality', () => ({ useGpsQuality: () => 'good' }));
jest.mock('../../src/services/HapticService', () => ({ HapticService: { trigger: jest.fn() } }));
jest.mock('../../src/services/VoiceCueService', () => ({
  VoiceCueService: { setLanguage: jest.fn(), setEnabled: jest.fn(), speak: jest.fn(async () => undefined) },
}));
jest.mock('../../src/services/RiderPreferencesService', () => ({
  RiderPreferencesService: { isVoiceCuesEnabled: () => true },
}));

jest.mock('../../src/services/guideRouteStore', () => ({ loadGuideRoute: async () => null }));

import { STOP_HOLD_MS } from '../../src/components/ride/useHoldToEnd';
import { RideField } from '../../src/components/ride/alpine/RideField';
import { RideNumbers } from '../../src/components/ride/alpine/RideNumbers';
import { useI18n } from '../../src/i18n/useI18n';
import { RIDE_GRID_ENABLED, RIDE_MAP_ENABLED } from '../../src/ride/rideViews';
import { setSimpleRide } from '../../src/ride/simpleRide';
import { HapticService } from '../../src/services/HapticService';
import { VoiceCueService } from '../../src/services/VoiceCueService';
import { RideAlpine } from '../../src/screens/alpine/RideAlpine';
import { ALPINE_DAY, ALPINE_NIGHT_RIDE } from '../../src/theme/alpineIvory';

type Props = React.ComponentProps<typeof RideAlpine>;
const RIDING: Props = {
  isRecording: true,
  gpsSignal: true,
  liveSpeed: 31.4 / 3.6,
  liveDistanceKm: 19.6,
  liveElapsedS: 2538.7,
  liveCoord: [21, 52],
};

let tree: TestRenderer.ReactTestRenderer;
const mount = (props: Partial<Props> = {}) => {
  act(() => {
    tree = TestRenderer.create(<RideAlpine {...RIDING} {...props} />);
  });
};
const update = (props: Partial<Props>) => act(() => tree.update(<RideAlpine {...RIDING} {...props} />));
const find = (testID: string) => tree.root.findAllByProps({ testID })[0];
const problem = () => find('ride-status-problem')!.findAllByType(Text)[0]!.props.children as string;
const label = (testID: string) => find(testID)!.props.accessibilityLabel as string;

type Json = { props: Record<string, unknown>; children: (Json | string)[] | null };
const words = (node: Json | string): string =>
  typeof node === 'string' ? node : (node.children ?? []).map(words).join('|');
const clock = () => /\d\d:\d\d:\d\d/.exec(screenText())?.[0];
const screenText = () => words(tree.toJSON() as unknown as Json);

beforeEach(() => {
  mockWindow = { width: 390, height: 844, scale: 3, fontScale: 1 };
  jest.mocked(VoiceCueService.speak).mockClear();
  jest.mocked(HapticService.trigger).mockClear();
  act(() => useI18n.getState().setLocale('pl'));
});
afterEach(() => act(() => tree.unmount()));

test('a part of the ride was not recorded: no false average, and a screen reader hears why (#565)', () => {
  mount({ unrecordedKm: 0.7 });
  expect(label('ride-metric-average')).toBe('Śr. prędkość: nieznana, bo telefon nie zapisał części jazdy');
  expect(screenText()).not.toContain('27,8');
  expect(screenText()).toContain('przerwa w zapisie');
  expect(label('ride-metric-distance')).toBe('Dystans: 19,6 km');
  update({ unrecordedKm: 0.7, isPaused: true });
  expect(label('ride-metric-average')).toContain('nieznana');
  act(() => useI18n.getState().setLocale('en'));
  expect(label('ride-metric-average')).toContain('not known, because the phone did not record a part of the ride');
  expect(screenText()).toContain('gap in recording');
  act(() => useI18n.getState().setLocale('pl'));
  update({ unrecordedKm: 0, isPaused: true }); // a pause alone is not a gap
  expect(label('ride-metric-average')).toBe('Śr. prędkość: 27,8 km/h');
});

test('the time of the gap is known: the true average, without that time (#565)', () => {
  mount({ unrecordedKm: 0.7, unrecordedS: 600, liveDistanceKm: 10, liveElapsedS: 2400 });
  expect(label('ride-metric-average')).toBe('Śr. prędkość: 20,0 km/h');
  expect(screenText()).not.toContain('przerwa w zapisie');
  // As long as the ride: it cannot be true.
  update({ unrecordedKm: 0.7, unrecordedS: 2400, liveDistanceKm: 10, liveElapsedS: 2400 });
  expect(label('ride-metric-average')).toContain('nieznana');
});

test.each([
  [21, 0.023, '—'],
  [59, 0.3, '—'],
  [120, 0.19, '—'],
  [60, 0.2, '12,0'],
])('after %i s and %s km the average reads %s (#701)', (liveElapsedS, liveDistanceKm, value) => {
  mount({ liveElapsedS, liveDistanceKm });
  expect(label('ride-metric-average')).toBe(`Śr. prędkość: ${value} km/h`);
});

test('riding: measured numbers, a bar without words and both actions', () => {
  mount();
  expect(label('ride-speed')).toBe('Prędkość: 31,4 km/h');
  expect(label('ride-metric-distance')).toBe('Dystans: 19,6 km');
  expect(clock()).toBe('00:42:18');
  expect(label('ride-metric-time')).toBe('Czas jazdy: 42 min');
  expect(label('ride-metric-average')).toBe('Śr. prędkość: 27,8 km/h');
  expect(find('ride-status-problem')).toBeUndefined(); // icons only
  expect(label('ride-status')).toMatch(
    /^Zapis trwa\. GPS dobry\. Wysyłka działa\. Bluetooth: brak czujników\. Bateria 82%\. Godzina \d\d:\d\d$/,
  );
  expect(screenText()).not.toMatch(/(^|\|)Jazda(\||$)/); // no title, the bar is in its place
  expect(find('ride-pause-button')).toBeDefined();
  expect(find('ride-stop-button')).toBeDefined();
  expect(find('ride-paused-screen')).toBeUndefined();
});

test('the configurable grid is on: a ride with a number has it, and the simple ride screen brings the fixed fields back (#719)', () => {
  expect([RIDE_GRID_ENABLED, RIDE_MAP_ENABLED]).toEqual([true, true]);
  mount({ unrecordedKm: 0.7 });
  const fixed = JSON.stringify(tree.toJSON());
  act(() => tree.unmount());
  mount({ rideId: '601', unrecordedKm: 0.7 });
  expect(find('ride-grid')).toBeDefined();
  expect(tree.root.findAllByType(RideNumbers)).toHaveLength(0);
  act(() => setSimpleRide(true));
  expect(find('ride-grid')).toBeUndefined();
  expect(tree.root.findAllByType(RideNumbers)).toHaveLength(1);
  expect(JSON.stringify(tree.toJSON())).toBe(fixed);
  act(() => setSimpleRide(false));
  expect(find('ride-grid')).toBeDefined();
});

test.each([{}, { isPaused: true }, { gpsSignal: false }])('nothing is made up: %j', (props) => {
  mount(props);
  expect(screenText()).not.toMatch(/Indoor|Tętno|Przetworzono|podczas postoju|w ruchu/i);
});

test.each([
  ['pl', false, 'Kończę jazdę…', 'ride-pause-button', 'ride-stop-button'],
  ['en', true, 'Ending the ride…', 'ride-paused-resume', 'ride-paused-stop'],
] as const)('ending the ride (%s, paused: %s): said at once, read out, buttons blocked until the result', (locale, isPaused, ending, first, stopId) => {
  act(() => useI18n.getState().setLocale(locale));
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
  const onStop = jest.fn();
  const props = { isPaused, onStop };
  mount(props);
  expect(screenText()).not.toContain(ending);
  update({ ...props, isStopping: true });
  expect(problem()).toBe(ending);
  expect(find('ride-ending')!.props.children).toBe(ending); // next to the buttons too
  expect(screenText()).not.toContain('31,4'); // no longer measured
  expect(announce.mock.calls).toEqual([[ending]]);
  const blocked = () => [first, stopId].map((id) => find(id)!.props.busy);
  expect(blocked()).toEqual([true, true]);
  // TalkBack's "End ride" action does not go through the blocked press.
  act(() => find(stopId)!.props.onAccessibilityAction({ nativeEvent: { actionName: 'endRide' } }));
  expect(onStop).not.toHaveBeenCalled();

  update({ ...props, isStopping: false, failedAction: 'stop' });
  expect(blocked()).toEqual([false, false]);
  expect(find('ride-stop-failed')!.props).toMatchObject({
    accessibilityRole: 'alert',
    children: locale === 'pl' ? 'Nie udało się zakończyć jazdy. Spróbuj ponownie.' : 'The ride could not be ended. Try again.',
  });
  act(() => find(stopId)!.props.onAccessibilityAction({ nativeEvent: { actionName: 'endRide' } }));
  expect(onStop).toHaveBeenCalledTimes(1);
  announce.mockRestore();
});

test.each([
  ['pl', 'pause', 'Nie udało się wstrzymać jazdy. Spróbuj ponownie.'],
  ['en', 'pause', 'The ride could not be paused. Try again.'],
  ['pl', 'resume', 'Nie udało się wznowić jazdy. Spróbuj ponownie.'],
  ['en', 'resume', 'The ride could not be resumed. Try again.'],
] as const)('%s: a failed %s is written under the buttons and read out', (locale, failedAction, message) => {
  act(() => useI18n.getState().setLocale(locale));
  const isPaused = failedAction === 'resume';
  mount({ isPaused });
  update({ isPaused, failedAction });
  expect(find(`ride-${failedAction}-failed`)!.props).toMatchObject({
    accessibilityRole: 'alert',
    accessibilityLiveRegion: 'assertive',
    children: message,
  });
  update({ isPaused: !isPaused });
  expect(screenText()).not.toContain(message);
});

test('a problem with the location of the phone stands under the numbers, with the way to the setting (#911)', () => {
  mount({ isPaused: true });
  expect(find('ride-location-services')).toBeUndefined();
  update({ isPaused: true, locationProblem: 'services' });
  expect(screenText()).toContain('Lokalizacja w telefonie jest wyłączona');
  expect(find('ride-location-services-open')).toBeDefined();
  expect(find('ride-paused-resume')).toBeDefined();
  expect(find('ride-paused-stop')).toBeDefined();
});

test('the unsent message does not push the numbers off the screen: it comes after them', () => {
  mount({ gpsRecoveryVisible: true });
  const order = tree.root
    .findAll((n) => ['ride-speed', 'gps-recovery', 'active-ride-metrics'].includes(n.props.testID as string))
    .map((n) => n.props.testID as string);
  expect([...new Set(order)]).toEqual(['ride-speed', 'active-ride-metrics', 'gps-recovery']);
});

test('before the first reading there are dashes, not zeros', () => {
  mount({ gpsSignal: false, liveCoord: null, liveSpeed: 0, liveDistanceKm: 0, liveElapsedS: 3 });
  expect(label('ride-speed')).toBe('Prędkość: Brak pomiaru. Czekam na GPS');
  expect(label('ride-metric-distance')).toBe('Dystans: — km');
  expect(label('ride-metric-average')).toBe('Śr. prędkość: — km/h');
  expect(clock()).toBe('00:00:03');
  expect(screenText()).not.toContain('0,0');
});

test('signal lost while riding: the old speed is not shown as the current one', () => {
  mount({ gpsSignal: false });
  expect(label('ride-speed')).toBe('Prędkość: Brak pomiaru. Czekam na GPS');
  expect(label('ride-metric-distance')).toBe('Dystans: 19,6 km');
  expect(label('ride-status')).toContain('Szukam GPS');
});

test('pause: measurement on hold, resume and end at hand, one spoken cue', () => {
  const onResume = jest.fn();
  mount({ onResume });
  expect(VoiceCueService.speak).not.toHaveBeenCalled();
  // Nothing is measured during a pause, so there is nothing to search for either.
  update({ onResume, isPaused: true, gpsSignal: false });
  expect(find('ride-paused-screen')).toBeDefined();
  expect(problem()).toBe('Pauza');
  expect(label('ride-speed')).toBe('Prędkość: Brak pomiaru. Pauza. Pomiar wstrzymany.');
  expect(label('ride-status')).not.toContain('GPS');
  expect(jest.mocked(VoiceCueService.speak).mock.calls).toEqual([['Jazda wstrzymana']]);
  act(() => find('ride-paused-resume')!.props.onPress());
  expect(onResume).toHaveBeenCalledTimes(1);
  expect(find('ride-paused-stop')).toBeDefined();
});

test('"Zakończ" ends the ride after the hold, not at a touch', () => {
  jest.useFakeTimers();
  try {
    const onStop = jest.fn();
    mount({ onStop });
    act(() => find('ride-stop-button')!.props.onPressIn());
    act(() => jest.advanceTimersByTime(STOP_HOLD_MS - 1));
    act(() => find('ride-stop-button')!.props.onPressOut());
    act(() => jest.advanceTimersByTime(STOP_HOLD_MS));
    expect(onStop).not.toHaveBeenCalled();
    act(() => find('ride-stop-button')!.props.onPressIn());
    act(() => jest.advanceTimersByTime(STOP_HOLD_MS));
    expect(onStop).toHaveBeenCalledTimes(1);
  } finally {
    jest.useRealTimers();
  }
});

test('points waiting to be sent: their own banner, spoken when it appears', () => {
  const onGpsRecoveryPress = jest.fn();
  mount({ onGpsRecoveryPress });
  expect(find('gps-recovery')).toBeUndefined();
  expect(label('ride-status')).toContain('Wysyłka działa');
  update({ onGpsRecoveryPress, gpsRecoveryVisible: true, unsentPoints: 128 });
  expect(label('ride-status')).toContain('Czeka 128 punktów'); // the same as the voice and the button
  // The GPS itself works: the banner must not turn that into a search.
  expect(label('ride-status')).toContain('GPS dobry');
  expect(VoiceCueService.speak).toHaveBeenCalledTimes(1);
  act(() => find('gps-recovery')!.props.onPress());
  expect(onGpsRecoveryPress).toHaveBeenCalledTimes(1);
  update({ onGpsRecoveryPress, gpsRecoveryVisible: true, gpsRecoveryBusy: true });
  expect(find('gps-recovery')!.props.busy).toBe(true);
});

test('points of the running ride wait: only the status bar says it (#556)', () => {
  mount();
  update({ unsentPoints: 128 });
  expect(label('ride-status')).toContain('Czeka 128 punktów');
  expect(find('gps-recovery')).toBeUndefined();
  expect(VoiceCueService.speak).not.toHaveBeenCalled();
  expect(HapticService.trigger).not.toHaveBeenCalled();
  update({ unsentPoints: 0 });
  expect(label('ride-status')).toContain('Wysyłka działa');
});

const warnings = () => jest.mocked(VoiceCueService.speak).mock.calls.map(([said]) => said);

test.each([
  ['with a network', false],
  ['slowly or without a network', true],
])('ending the ride %s: the usual sending is no alarm (#501)', (_how, stillWaiting) => {
  mount();
  update({ isStopping: true });
  update({ isStopping: true, gpsRecoveryVisible: true });
  expect(find('gps-recovery')).toBeUndefined();
  // What happened on the phone: the summary covers the screen, which has no ride and no button.
  update({ isRecording: false, gpsRecoveryVisible: true });
  update({ isRecording: false, gpsRecoveryVisible: stillWaiting });
  expect(find('gps-recovery')).toBeUndefined();
  expect(warnings()).toEqual([]);
});

test('a STOP that failed while points wait: the warning comes together with the button', () => {
  mount();
  update({ isStopping: true, gpsRecoveryVisible: true });
  expect(warnings()).toEqual([]);
  update({ isStopping: false, failedAction: 'stop', gpsRecoveryVisible: true });
  expect(find('gps-recovery')).toBeDefined();
  expect(warnings()).toHaveLength(1);
  // The voice is off by default: the touch says to look, the screen says why.
  expect(jest.mocked(HapticService.trigger).mock.calls).toEqual([['ride_warning']]);
});

test.each([
  ['pl', /bezpieczne w telefonie/, /dotknij/i],
  ['en', /safe on the phone/, /tap/i],
] as const)('%s: the warning says that the data is safe and does not ask to tap a phone in a pocket', (locale, safe, touch) => {
  act(() => useI18n.getState().setLocale(locale));
  mount();
  update({ gpsRecoveryVisible: true });
  expect(warnings()).toEqual([expect.stringMatching(safe)]);
  expect(warnings()[0]).not.toMatch(touch);
});

test.each([false, true])('every field looks like the speed field (night: %s, #502)', (night) => {
  mount({ night });
  const ids = ['ride-speed', 'ride-metric-distance', 'ride-metric-time', 'ride-metric-average'];
  const look = (id: string) => {
    const field = tree.root.findAllByType(RideField).find((f) => f.props.testID === id)!;
    const box = StyleSheet.flatten(field.findAll((n) => (n.type as unknown) === 'View')[0]!.props.style);
    const [label, value] = field.findAll((n) => (n.type as unknown) === 'Text');
    const { fontSize, letterSpacing, fontFamily, color } = StyleSheet.flatten(value!.props.style);
    return {
      face: (box as Record<string, unknown>).experimental_backgroundImage ?? box.backgroundColor,
      box: [box.borderColor, box.borderWidth, box.borderRadius, box.alignItems],
      shadow: box.boxShadow,
      label: StyleSheet.flatten(label!.props.style),
      value: [fontFamily, color, (letterSpacing! / fontSize!).toFixed(2)],
    };
  };
  for (const id of ids) expect(look(id)).toEqual(look('ride-speed'));
});

test('a ride over 10 hours and over 100 km', () => {
  mount({ liveDistanceKm: 312.46, liveElapsedS: 12 * 3600 + 34 * 60 + 56 });
  expect(clock()).toBe('12:34:56');
  expect(label('ride-metric-time')).toBe('Czas jazdy: 12 h 34 min');
  expect(label('ride-metric-distance')).toBe('Dystans: 312,5 km');
});

test('without a ride there is nothing to pause or end, only a way back', () => {
  const onBackToToday = jest.fn();
  mount({ isRecording: false, onBackToToday });
  expect(screenText()).toContain('Żadna jazda teraz nie trwa.');
  expect([find('ride-status'), find('ride-stop-button'), find('ride-speed')]).toEqual([undefined, undefined, undefined]);
  act(() => find('ride-none-back')!.props.onPress());
  expect(onBackToToday).toHaveBeenCalledTimes(1);
});

test('night uses the night colours, day the day ones', () => {
  const inkOf = () =>
    StyleSheet.flatten(find('ride-metric-distance')!.findAll((n) => (n.type as unknown) === 'Text')[0]!.props.style).color;
  const background = () => StyleSheet.flatten(find('active-ride-screen')!.props.style).backgroundColor;
  mount({ night: true });
  expect(inkOf()).toBe(ALPINE_NIGHT_RIDE.ink);
  expect(background()).toBe(ALPINE_NIGHT_RIDE.screenFace.colors[0]);
  update({ night: false });
  expect(inkOf()).toBe(ALPINE_DAY.ink);
  expect(background()).toBe(ALPINE_DAY.bgTop);
});

test('text enlarged to 200 %: the numbers go one under another, the actions stay outside the scroll', () => {
  const basis = () => StyleSheet.flatten(find('ride-metric-distance')!.props.style).flexBasis;
  mount();
  expect(basis()).toBe('45%');
  act(() => tree.unmount());
  mockWindow = { ...mockWindow, fontScale: 2 };
  mount();
  expect(basis()).toBe('100%');
  const scroll = tree.root.findAll((n) => n.props.contentContainerStyle)[0]!;
  expect(scroll.findAllByProps({ testID: 'ride-speed' }).length).toBeGreaterThan(0);
  expect(scroll.findAllByProps({ testID: 'ride-stop-button' })).toHaveLength(0);
});

test('a low phone gives up room around the numbers, a tall one makes them larger', () => {
  const look = (height: number) => {
    mockWindow = { width: 360, height, scale: 2, fontScale: 1 };
    mount();
    const field = tree.root.findAllByType(RideField).find((f) => f.props.testID === 'ride-speed')!;
    const { minHeight, flexGrow } = StyleSheet.flatten(field.props.style);
    const { size, compact } = field.props;
    act(() => tree.unmount());
    return { size, compact, minHeight, flexGrow };
  };
  const [low, usual, tall] = [look(640), look(740), look(800)];
  expect([low!.compact, usual!.compact, tall!.compact]).toEqual([true, false, false]);
  expect(low!.minHeight).toBeLessThan(usual!.minHeight as number);
  expect(low!.size).toBe(usual!.size);
  expect(tall!.size).toBeGreaterThan(usual!.size);
  expect(tall!.flexGrow).toBeGreaterThan(0); // fills the screen instead of leaving a hole
  mount();
});

test('a speed of 100 and more in a large text is drawn smaller, so its unit stays in the line', () => {
  const size = (kmh: number, fontScale: number) => {
    mockWindow = { width: 320, height: 712, scale: 2, fontScale };
    mount({ liveSpeed: kmh / 3.6 });
    const value = tree.root.findAllByType(RideField).find((n) => n.props.testID === 'ride-speed')!.props.size as number;
    act(() => tree.unmount());
    return value;
  };
  expect(size(100.5, 1)).toBe(size(27.4, 1));
  expect(size(100.5, 2)).toBeLessThan(size(27.4, 2));
  mount();
});

test('a pause in a large text is said once on the screen, and still in full by a screen reader', () => {
  mockWindow = { ...mockWindow, fontScale: 2 };
  mount({ isPaused: true });
  expect(screenText()).not.toContain('Pomiar wstrzymany');
  expect(label('ride-speed')).toContain('Pauza. Pomiar wstrzymany.');
  expect(problem()).toBe('Pauza');
});

describe('the ride time counts every second by itself (#499)', () => {
  let toState: (state: string) => void;
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
      toState = listener as never;
      return { remove: () => undefined } as never;
    });
  });
  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });
  const pass = (ms: number) => act(() => jest.advanceTimersByTime(ms));
  const time = (seconds: number) => `00:${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  /** Lets `seconds` pass and returns what was on the screen after each of them. */
  const watch = (seconds: number, recorded?: (second: number) => Partial<Props> | null) => {
    const seen: string[] = [];
    for (let i = 1; i <= seconds; i += 1) {
      pass(1000);
      const next = recorded?.(i);
      if (next) update(next);
      seen.push(clock()!);
    }
    return seen;
  };
  const run = (from: number, count: number) => Array.from({ length: count }, (_, i) => time(from + 1 + i));

  test('consecutive seconds, also when the recorded time comes every 2 s and a little late', () => {
    mount({ liveElapsedS: 100 });
    expect(watch(20, (i) => (i % 2 ? null : { liveElapsedS: 100 + i }))).toEqual(run(100, 20));
    // The recorded time is cut to whole seconds, so it may step by 1 or by 3.
    expect(watch(6, (i) => (i % 2 ? null : { liveElapsedS: 120 + i + (i === 4 ? 1 : 0) }))).toEqual(run(120, 6));
  });

  test('only the time field is drawn again, and a screen reader gets a new text once a minute', () => {
    mount({ liveElapsedS: 100 });
    const average = find('ride-metric-average')!.props;
    const labels = new Set<string>();
    for (let i = 0; i < 30; i += 1) {
      pass(1000);
      labels.add(label('ride-metric-time'));
    }
    expect([...labels]).toEqual(['Czas jazdy: 1 min', 'Czas jazdy: 2 min']);
    expect(find('ride-metric-average')!.props).toBe(average);
    expect(find('ride-metric-time')!.props.accessibilityLiveRegion).toBeUndefined();
  });

  test('a pause stops it, without going back; it goes on after resume', () => {
    mount({ liveElapsedS: 100 });
    expect(watch(1)).toEqual([time(101)]);
    update({ liveElapsedS: 100, isPaused: true });
    expect(new Set(watch(30))).toEqual(new Set([time(101)]));
    expect(label('ride-metric-time')).toBe('Czas jazdy: 00:01:41'); // it stands, so it is read in full
    update({ liveElapsedS: 102, isPaused: true });
    expect(clock()).toBe(time(102));
    update({ liveElapsedS: 102 });
    expect(watch(5, (i) => (i % 2 ? null : { liveElapsedS: 102 + i }))).toEqual(run(102, 5));
  });

  test('out of sight it does not count; back on the screen it shows the right time at once', () => {
    mount({ liveElapsedS: 100 });
    update({ liveElapsedS: 100, visible: false });
    expect(jest.getTimerCount()).toBe(0);
    expect(new Set(watch(40))).toEqual(new Set([time(100)]));
    update({ liveElapsedS: 100, visible: true });
    expect(clock()).toBe(time(140));
  });

  test('return from the background, where the monotonic clock may have slept: the recorded time wins', () => {
    mount({ liveElapsedS: 100 });
    act(() => toState('background'));
    expect(jest.getTimerCount()).toBe(0);
    jest.setSystemTime(Date.now() + 600_000); // the phone slept: only its wall clock went on
    act(() => toState('active'));
    update({ liveElapsedS: 701 });
    expect(clock()).toBe(time(701));
    expect(watch(4, (i) => (i % 2 ? null : { liveElapsedS: 701 + i }))).toEqual(run(701, 4));
  });

  test('a restored ride: from zero to its time, and on', () => {
    mount({ liveElapsedS: 0 });
    pass(2000);
    update({ liveElapsedS: 1234 });
    expect(clock()).toBe(time(1234));
    expect(watch(3)).toEqual(run(1234, 3));
  });

  test.each([
    ['ahead', 3_600],
    ['back', -60],
    ['back before the start of the ride', -3_600],
  ])('the phone clock set %s during the ride: still one second at a time', (_how, shift) => {
    mount({ liveElapsedS: 100 });
    expect(watch(4, (i) => (i % 2 ? null : { liveElapsedS: 100 + i }))).toEqual(run(100, 4));
    jest.setSystemTime(Date.now() + shift * 1000);
    const recorded = (i: number) => Math.max(0, 104 + i + shift);
    expect(watch(10, (i) => (i % 2 ? null : { liveElapsedS: recorded(i) }))).toEqual(run(104, 10));
    update({ liveElapsedS: recorded(10), isPaused: true });
    expect(clock()).toBe(time(114));
  });
});

test('English', () => {
  act(() => useI18n.getState().setLocale('en'));
  mount();
  expect(label('ride-speed')).toBe('Speed: 31.4 km/h');
  expect(label('ride-status')).toMatch(
    /^Recording\. Good GPS\. Sending works\. Bluetooth: no sensors\. Battery 82%\. Time \d\d:\d\d$/,
  );
});

test('standing without a pause does not count in the average; distance and time do not change (item 141)', () => {
  mount({ liveDistanceKm: 10, liveElapsedS: 2100, stoppedS: 300 });
  expect(label('ride-metric-average')).toBe('Śr. prędkość: 20,0 km/h');
  expect(label('ride-metric-distance')).toBe('Dystans: 10,0 km');
  expect(clock()).toBe('00:35:00');
  // Together with a gap of a known time.
  update({ liveDistanceKm: 10, liveElapsedS: 2700, stoppedS: 300, unrecordedKm: 0.7, unrecordedS: 600 });
  expect(label('ride-metric-average')).toBe('Śr. prędkość: 20,0 km/h');
  // The way counted while standing leaves the average with its time, not the distance.
  update({ liveDistanceKm: 10, liveElapsedS: 2100, stoppedS: 300, stoppedM: 500 });
  expect(label('ride-metric-average')).toBe('Śr. prędkość: 19,0 km/h');
  expect(label('ride-metric-distance')).toBe('Dystans: 10,0 km');
});
