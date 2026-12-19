/** New ride screen with its pause (#424 PR-10): true facts only, the same cues and testIDs as the old one. */
import React from 'react';
import { AccessibilityInfo, StyleSheet } from 'react-native';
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
jest.mock('../../src/theme/useAlpineFonts', () => ({ useAlpineFonts: () => undefined }));
jest.mock('../../src/hooks/useBatteryPct', () => ({ useBatteryPct: () => 81.6 }));
jest.mock('../../src/services/SoundService', () => ({ SoundService: { play: async () => undefined } }));
jest.mock('../../src/services/HapticService', () => ({ HapticService: { trigger: () => undefined } }));
jest.mock('../../src/services/VoiceCueService', () => ({
  VoiceCueService: { setLanguage: jest.fn(), setEnabled: jest.fn(), speak: jest.fn(async () => undefined) },
}));
jest.mock('../../src/services/RiderPreferencesService', () => ({
  RiderPreferencesService: { isVoiceCuesEnabled: () => true },
}));

import { STOP_HOLD_MS } from '../../src/components/ride/alpine/AlpineRideActions';
import { useI18n } from '../../src/i18n/useI18n';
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
const label = (testID: string) => find(testID)!.props.accessibilityLabel as string;

type Json = { props: Record<string, unknown>; children: (Json | string)[] | null };
const words = (node: Json | string): string =>
  typeof node === 'string' ? node : (node.children ?? []).map(words).join('|');
const screenText = () => words(tree.toJSON() as unknown as Json);

beforeEach(() => {
  mockWindow = { width: 390, height: 844, scale: 3, fontScale: 1 };
  jest.mocked(VoiceCueService.speak).mockClear();
  act(() => useI18n.getState().setLocale('pl'));
});
afterEach(() => act(() => tree.unmount()));

test('riding: measured numbers, the chip and both actions', () => {
  mount();
  expect(label('ride-speed')).toBe('Prędkość: 31,4 km/h');
  expect(label('ride-metric-distance')).toBe('Dystans: 19,6 km');
  expect(label('ride-metric-time')).toBe('Czas jazdy: 00:42:18');
  expect(label('ride-metric-average')).toBe('Śr. prędkość: 27,8 km/h');
  expect(find('ride-state-chip')!.props.label).toBe('Zapis trwa');
  expect(screenText()).toContain('GPS działa · Bateria 82%');
  expect(find('ride-pause-button')).toBeDefined();
  expect(find('ride-stop-button')).toBeDefined();
  expect(find('ride-paused-screen')).toBeUndefined();
});

test.each([{}, { isPaused: true }, { gpsSignal: false }])('nothing is made up: %j', (props) => {
  mount(props);
  expect(label('ride-metric-heart-rate')).toBe('Tętno: Brak pomiaru');
  expect(screenText()).not.toMatch(/Indoor|Przetworzono|podczas postoju|w ruchu/i);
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
  expect(find('ride-state-chip')!.props.label).toBe(ending);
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

test('a large text does not push the speed off the screen: the unsent message comes after it', () => {
  mount({ gpsRecoveryVisible: true });
  const order = tree.root
    .findAll((n) => ['ride-speed', 'gps-recovery', 'active-ride-metrics'].includes(n.props.testID as string))
    .map((n) => n.props.testID as string);
  expect([...new Set(order)]).toEqual(['ride-speed', 'gps-recovery', 'active-ride-metrics']);
});

test('before the first reading there are dashes, not zeros', () => {
  mount({ gpsSignal: false, liveCoord: null, liveSpeed: 0, liveDistanceKm: 0, liveElapsedS: 3 });
  expect(label('ride-speed')).toBe('Prędkość: Brak pomiaru. Szukam GPS');
  expect(label('ride-metric-distance')).toBe('Dystans: — km');
  expect(label('ride-metric-average')).toBe('Śr. prędkość: — km/h');
  expect(label('ride-metric-time')).toBe('Czas jazdy: 00:00:03');
  expect(screenText()).not.toContain('0,0');
});

test('signal lost while riding: the old speed is not shown as the current one', () => {
  mount({ gpsSignal: false });
  expect(label('ride-speed')).toBe('Prędkość: Brak pomiaru. Szukam GPS');
  expect(label('ride-metric-distance')).toBe('Dystans: 19,6 km');
  expect(screenText()).toContain('Szukam GPS · Bateria');
});

test('pause: measurement on hold, resume and end at hand, one spoken cue', () => {
  const onResume = jest.fn();
  mount({ onResume });
  expect(VoiceCueService.speak).not.toHaveBeenCalled();
  // Nothing is measured during a pause, so there is nothing to search for either.
  update({ onResume, isPaused: true, gpsSignal: false });
  expect(find('ride-paused-screen')).toBeDefined();
  expect(find('ride-state-chip')!.props.label).toBe('Pauza');
  expect(label('ride-speed')).toBe('Prędkość: Brak pomiaru. Pauza. Pomiar wstrzymany.');
  expect(screenText()).not.toContain('Szukam GPS');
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
  update({ onGpsRecoveryPress, gpsRecoveryVisible: true });
  // The GPS itself works: the banner must not turn that into a search.
  expect(screenText()).toContain('GPS działa');
  expect(VoiceCueService.speak).toHaveBeenCalledTimes(1);
  act(() => find('gps-recovery')!.props.onPress());
  expect(onGpsRecoveryPress).toHaveBeenCalledTimes(1);
  update({ onGpsRecoveryPress, gpsRecoveryVisible: true, gpsRecoveryBusy: true });
  expect(find('gps-recovery')!.props.busy).toBe(true);
});

test('without a ride there is nothing to pause or end, only a way back', () => {
  const onBackToToday = jest.fn();
  mount({ isRecording: false, onBackToToday });
  expect(screenText()).toContain('Żadna jazda teraz nie trwa.');
  expect([find('ride-state-chip'), find('ride-stop-button'), find('ride-speed')]).toEqual([undefined, undefined, undefined]);
  act(() => find('ride-none-back')!.props.onPress());
  expect(onBackToToday).toHaveBeenCalledTimes(1);
});

test('night uses the night colours, day the day ones', () => {
  const inkOf = () =>
    StyleSheet.flatten(tree.root.findAll((n) => (n.type as unknown) === 'Text' && n.props.accessibilityRole === 'header')[0]!.props.style).color;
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

test('English', () => {
  act(() => useI18n.getState().setLocale('en'));
  mount();
  expect(label('ride-speed')).toBe('Speed: 31.4 km/h');
  expect(label('ride-metric-heart-rate')).toBe('Heart rate: No reading');
});
