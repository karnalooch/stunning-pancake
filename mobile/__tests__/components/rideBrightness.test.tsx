/** Brightness on the ride screen (#704, UKLAD-JAZDY-01 part B): the gesture, the limits and giving it back. */
import React from 'react';
import { AccessibilityInfo, AppState, Platform, StyleSheet, type ViewStyle } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

let mockWindow = { width: 360, height: 800, scale: 3, fontScale: 1 };
let mockModule: object | null = {};
const mockLibrary = {
  BrightnessMode: { AUTOMATIC: 1, MANUAL: 2 },
  getSystemBrightnessModeAsync: jest.fn(async () => 2),
  getBrightnessAsync: jest.fn(async () => 0.7),
  setBrightnessAsync: jest.fn(async (_level: number) => undefined),
  restoreSystemBrightnessAsync: jest.fn(async () => undefined),
};
jest.mock('expo-brightness', () => mockLibrary);
jest.mock('expo', () => ({ requireOptionalNativeModule: () => mockModule }));
// The stored route has its own tests (routeGuide*, guideRoute*): none here.
jest.mock('../../src/services/guideRouteStore', () => ({ loadGuideRoute: async () => null }));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View };
});
jest.mock('../../src/theme/useAlpineFonts', () => ({ useAlpineFonts: () => undefined }));
jest.mock('../../src/hooks/useBatteryPct', () => ({ useBatteryPct: () => 80 }));
jest.mock('../../src/hooks/useWhileShown', () => ({ useWhileShown: () => undefined }));
jest.mock('../../src/hooks/useGpsQuality', () => ({ useGpsQuality: () => 'good' }));
jest.mock('../../src/services/phoneRideChecks', () => ({}));
jest.mock('../../src/services/HapticService', () => ({ HapticService: { trigger: jest.fn() } }));
jest.mock('../../src/services/VoiceCueService', () => ({
  VoiceCueService: { setLanguage: jest.fn(), setEnabled: jest.fn(), speak: jest.fn(async () => undefined) },
}));
jest.mock('../../src/services/RiderPreferencesService', () => ({
  RiderPreferencesService: { isVoiceCuesEnabled: () => false },
}));

import { START_DAY, START_NIGHT, forgetRideBrightness } from '../../src/components/ride/brightness/useRideBrightness';
import { STOP_HOLD_MS } from '../../src/components/ride/useHoldToEnd';
import { useI18n } from '../../src/i18n/useI18n';
import { RideAlpine } from '../../src/screens/alpine/RideAlpine';

type Props = React.ComponentProps<typeof RideAlpine>;
const onPause = jest.fn();
const onStop = jest.fn();
const RIDING: Props = { isRecording: true, gpsSignal: true, liveElapsedS: 100, onPause, onStop };

let tree: TestRenderer.ReactTestRenderer;
let appState: ((state: string) => void)[] = [];
let screenReader = false;
let reduceMotion = false;

const find = (testID: string) => tree.root.findAllByProps({ testID })[0]!;
const has = (testID: string) => tree.root.findAllByProps({ testID }).length > 0;
const pass = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
const update = async (props: Partial<Props>) => {
  await act(async () => tree.update(<RideAlpine {...RIDING} {...props} />));
};
const mount = async (props: Partial<Props> = {}) => {
  await act(async () => {
    tree = TestRenderer.create(<RideAlpine {...RIDING} {...props} />);
  });
};

/** The sun is at y 668..732 of the page; the finger starts in its middle. */
const START_Y = 700;
/** Page y of a knob that stands at `level`: its lowest place is 638, the travel 144 dp. */
const yAt = (level: number, min = 0.25) => 638 - ((level - min) / (1 - min)) * 144;
const touch = (testID: string, handler: string, pageY: number, locationY = 32, pageX = 40) =>
  act(async () => void find(testID).props[handler]({ nativeEvent: { pageX, pageY, locationY } }));
const sun = (handler: 'Grant' | 'Move' | 'Release', pageY = START_Y, pageX = 40) =>
  touch('ride-brightness-button', `onResponder${handler}`, pageY, 32, pageX);
async function openBelt() {
  await sun('Grant');
  await pass(900);
}
const lastSet = () => mockLibrary.setBrightnessAsync.mock.calls.at(-1)?.[0];
const sets = () => mockLibrary.setBrightnessAsync.mock.calls.length;
const restores = () => mockLibrary.restoreSystemBrightnessAsync.mock.calls.length;
const shownValue = () => find('ride-brightness-value').props.children as string;
const toState = (state: string) => act(async () => appState.forEach((listener) => listener(state)));
const press = (testID: string) => act(async () => void find(testID).props.onPress());
const action = (actionName: string) =>
  act(async () => void find('ride-brightness-button').props.onAccessibilityAction({ nativeEvent: { actionName } }));
const sunLabel = () => find('ride-brightness-button').props.accessibilityLabel as string;
/** The belt drawn and the knob brought to `level` by one held gesture, then released. */
async function setTo(level: number) {
  await openBelt();
  await sun('Move', yAt(0.7));
  await sun('Move', yAt(level));
  await sun('Release', yAt(level));
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  jest.replaceProperty(Platform, 'OS', 'android');
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    appState.push(listener as never);
    return { remove: () => undefined } as never;
  });
  jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockImplementation(async () => screenReader);
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockImplementation(async () => reduceMotion);
  appState = [];
  screenReader = false;
  reduceMotion = false;
  mockModule = {};
  mockWindow = { width: 360, height: 800, scale: 3, fontScale: 1 };
  mockLibrary.getSystemBrightnessModeAsync.mockImplementation(async () => 2);
  mockLibrary.getBrightnessAsync.mockImplementation(async () => 0.7);
  mockLibrary.setBrightnessAsync.mockImplementation(async () => undefined);
  forgetRideBrightness();
  act(() => useI18n.getState().setLocale('pl'));
});
afterEach(() => {
  act(() => tree.unmount());
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('opening', () => {
  test('a tap, a short hold and a finger that wandered off change nothing', async () => {
    await mount();
    await sun('Grant');
    await pass(899);
    expect(has('ride-brightness-ring')).toBe(true);
    await sun('Release');
    await pass(2000);
    await sun('Grant');
    await sun('Move', START_Y - 60);
    await pass(2000);
    expect(has('ride-brightness-belt')).toBe(false);
    expect(sets()).toBe(0);
  });

  test('900 ms of holding grows the belt at the current level of the phone, without changing it', async () => {
    await mount();
    await openBelt();
    expect(has('ride-brightness-belt')).toBe(true);
    expect(shownValue()).toBe('70%');
    expect(has('ride-brightness-knob')).toBe(true);
    expect(sets()).toBe(0);
  });

  test('no jump: nothing changes until the held finger reaches the knob, then it follows both ways', async () => {
    await mount();
    await openBelt();
    await sun('Move', 640);
    await sun('Move', yAt(0.7) + 5);
    expect(sets()).toBe(0);
    await sun('Move', yAt(0.7) - 6);
    expect(lastSet()).toBeCloseTo(0.731, 2);
    await sun('Move', 300);
    expect(lastSet()).toBe(1);
    await sun('Move', yAt(0.4));
    expect(lastSet()).toBeCloseTo(0.4, 2);
  });

  test.each([
    ['day', false, 0.25],
    ['night', true, 0.1],
  ])('the lowest level by %s', async (_name, night, min) => {
    await mount({ night });
    await openBelt();
    await sun('Move', yAt(0.7, min));
    await sun('Move', 900);
    expect(lastSet()).toBe(min);
    expect(shownValue()).toBe(`${min * 100}%`);
  });

  test('a phone darker than the minimum: the knob stands at the bottom until it is moved', async () => {
    mockLibrary.getBrightnessAsync.mockImplementation(async () => 0.15);
    await mount();
    await openBelt();
    expect(shownValue()).toBe('15%');
    await sun('Move', yAt(0.25));
    expect(sets()).toBe(0);
    await sun('Move', yAt(0.3));
    expect(lastSet()).toBeCloseTo(0.3, 2);
  });

});

describe('automatic brightness of the phone: the level is not known', () => {
  const track = (handler: 'Grant' | 'Move', pageY: number, locationY = 0) =>
    touch('ride-brightness-track', `onResponder${handler}`, pageY, locationY);
  const knobStyle = () => StyleSheet.flatten(find('ride-brightness-knob').props.style as ViewStyle);
  /** Centre of the knob from the top of the track. */
  const centre = (level: number, min: number) => 172 - ((level - min) / (1 - min)) * 144;

  beforeEach(() => mockLibrary.getSystemBrightnessModeAsync.mockImplementation(async () => 1));

  test.each([
    ['day', false, START_DAY, 0.25],
    ['night', true, START_NIGHT, 0.1],
  ])('%s: an outline at the start level, and coming from below does not dim', async (_n, night, start, min) => {
    await mount({ night });
    await openBelt();
    expect(mockLibrary.getBrightnessAsync).not.toHaveBeenCalled();
    expect(shownValue()).toBe(' ');
    expect(knobStyle().bottom).toBeCloseTo(((start - min) / (1 - min)) * 144, 5);
    expect(knobStyle().backgroundColor).toBeUndefined(); // the outline alone
    expect(knobStyle().borderColor).toBeDefined();
    // Up from the sun through the bottom of the track, short of the knob.
    for (const pageY of [660, 640, yAt(start, min) + 3]) await sun('Move', pageY);
    expect(sets()).toBe(0);
    await sun('Move', yAt(start, min));
    expect(sets()).toBe(0); // reaching it is not yet a change
    await sun('Move', yAt(start, min) - 6);
    expect(lastSet()).toBeCloseTo(start + (6 / 144) * (1 - min), 5);
    expect(shownValue()).toBe(`${Math.round(lastSet()! * 100)}%`);
    expect(knobStyle().backgroundColor).toBeDefined();
  });

  test('the start levels are 80 % by day and 30 % at night', () => {
    expect([START_DAY, START_NIGHT]).toEqual([0.8, 0.3]);
  });

  test('a touch on the track beside the knob changes nothing until the finger reaches it', async () => {
    await mount();
    await openBelt();
    await sun('Release');
    const at = centre(START_DAY, 0.25);
    await track('Grant', 500, 190); // far below the knob
    await track('Move', 500 - (190 - at) + 5);
    expect(sets()).toBe(0);
    await track('Move', 500 - (190 - at) - 6);
    expect(lastSet()).toBeCloseTo(START_DAY + (6 / 144) * 0.75, 5);
  });

  test('the knob itself is dragged from where it stands', async () => {
    await mount({ night: true });
    await openBelt();
    await sun('Release');
    await track('Grant', 500, centre(START_NIGHT, 0.1) - 10);
    expect(sets()).toBe(0);
    await track('Move', 520);
    expect(lastSet()).toBeCloseTo(START_NIGHT - (20 / 144) * 0.9, 5);
  });

  test('back to "Auto": the outline again, at the start level', async () => {
    await mount();
    await openBelt();
    await sun('Move', yAt(START_DAY));
    await sun('Move', yAt(0.4));
    await sun('Release', yAt(0.4));
    expect(shownValue()).toBe('40%');
    await press('ride-brightness-auto');
    expect(shownValue()).toBe(' ');
    expect(knobStyle().bottom).toBeCloseTo(((START_DAY - 0.25) / 0.75) * 144, 5);
    expect(knobStyle().backgroundColor).toBeUndefined();
    const was = sets();
    await track('Grant', 500, 190);
    expect(sets()).toBe(was);
  });

  test.each([
    ['day, up', false, 'increment', START_DAY + 0.1],
    ['night, down', true, 'decrement', START_NIGHT - 0.1],
  ])('a screen reader starts from the start level: %s', async (_n, night, name, expected) => {
    screenReader = true;
    await mount({ night });
    await action(name);
    expect(lastSet()).toBeCloseTo(expected, 5);
  });

});

describe('the open belt', () => {
  const track = (handler: 'Grant' | 'Move', pageY: number, locationY = 0) =>
    touch('ride-brightness-track', `onResponder${handler}`, pageY, locationY);

  test('the knob is dragged from where it is; a touch elsewhere on the track moves it there', async () => {
    await mount();
    await openBelt();
    await sun('Release');
    const centre = 172 - ((0.7 - 0.25) / 0.75) * 144;
    await track('Grant', 500, centre + 10); // on the knob, off its centre
    expect(sets()).toBe(0);
    await track('Move', 520);
    expect(lastSet()).toBeCloseTo(0.7 - (20 / 144) * 0.75, 3);
    await track('Grant', 400, 28);
    expect(lastSet()).toBe(1);
  });

  test('"Auto" gives the phone its brightness back and is remembered as the choice', async () => {
    await mount();
    await setTo(0.5);
    const before = restores();
    await press('ride-brightness-auto');
    expect(restores()).toBe(before + 1);
    expect(find('ride-brightness-auto').props.accessibilityState).toEqual({ selected: true });
    const after = sets();
    await toState('background');
    await toState('active');
    expect(sets()).toBe(after);
  });

  test('closes 3 s after the last touch, not while a finger is on it; elsewhere closes at once', async () => {
    await mount();
    await openBelt();
    await pass(10_000); // the finger is still on the sun
    expect(has('ride-brightness-belt')).toBe(true);
    await sun('Release');
    await pass(2900);
    await track('Grant', 500, 100);
    await pass(10_000);
    expect(has('ride-brightness-belt')).toBe(true);
    await act(async () => void find('ride-brightness-track').props.onResponderRelease());
    await pass(2999);
    expect(has('ride-brightness-belt')).toBe(true);
    await pass(400);
    expect(has('ride-brightness-belt')).toBe(false);
    await openBelt();
    await sun('Release');
    await press('ride-brightness-backdrop');
    await pass(400);
    expect(has('ride-brightness-belt')).toBe(false);
  });

  test('"Pause" and "End" stay, work as before and close it', async () => {
    await mount();
    await openBelt();
    await sun('Release');
    expect(has('ride-pause-button')).toBe(true);
    const pair = tree.root.findAll((n) => typeof n.props.onTouchStart === 'function')[0]!;
    await act(async () => void pair.props.onTouchStart());
    await press('ride-pause-button');
    await pass(400);
    expect(onPause).toHaveBeenCalledTimes(1);
    expect(has('ride-brightness-belt')).toBe(false);

    await openBelt();
    await sun('Release');
    await act(async () => void find('ride-stop-button').props.onPressIn());
    await pass(STOP_HOLD_MS - 1);
    expect(onStop).not.toHaveBeenCalled();
    await pass(1);
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  test('a pause closes it, also without a finger on a button', async () => {
    await mount();
    await openBelt();
    await sun('Release');
    await update({ isPaused: true });
    expect(has('ride-brightness-belt')).toBe(false);
    expect(has('ride-brightness-button')).toBe(true);
  });
});

describe('giving the brightness back', () => {
  test.each([
    ['STOP', { isStopping: true }],
    ['another screen', { visible: false }],
    ['the end of the ride', { isRecording: false }],
  ] as const)('%s', async (_name, props) => {
    await mount();
    await setTo(0.5);
    const before = restores();
    await update(props);
    expect(restores()).toBeGreaterThan(before);
    expect(has('ride-brightness-belt')).toBe(false);
  });

  test('background gives it back and coming back to the ride sets the chosen level again', async () => {
    await mount();
    await setTo(0.5);
    const [before, was] = [restores(), sets()];
    await toState('background');
    expect(restores()).toBeGreaterThan(before);
    expect(sets()).toBe(was);
    await toState('active');
    expect(lastSet()).toBeCloseTo(0.5, 2);
    expect(sets()).toBe(was + 1);
  });

  test('a STOP that failed: the ride goes on with the chosen level', async () => {
    await mount();
    await setTo(0.5);
    await update({ isStopping: true });
    const was = sets();
    await update({ failedAction: 'stop' });
    expect(sets()).toBe(was + 1);
  });

  test('an error that takes the screen away', async () => {
    await mount();
    await setTo(0.5);
    const before = restores();
    act(() => tree.unmount());
    expect(restores()).toBeGreaterThan(before);
  });

  test('a new mount of the same ride keeps the choice; after the ride it starts on "Auto"', async () => {
    await mount();
    await setTo(0.5);
    act(() => tree.unmount());
    await mount();
    expect(lastSet()).toBeCloseTo(0.5, 2);
    act(() => tree.unmount());
    forgetRideBrightness();
    const was = sets();
    await mount();
    expect(sets()).toBe(was);
    expect(sunLabel()).toBe('Jasność ekranu, automatyczna');
  });
});

describe('a brightness module that is missing or fails', () => {
  test('missing: no sun, and the row of actions is as it was', async () => {
    mockModule = null;
    await mount();
    expect(has('ride-brightness-button')).toBe(false);
    expect(StyleSheet.flatten(find('ride-pause-button').props.style as ViewStyle).flexBasis).toBe(112);
    await press('ride-pause-button');
    expect(onPause).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
    expect(restores()).toBe(0);
    await mount();
  });

  test('setting fails: given back, the belt closes, the sun rests where it was, the ride goes on', async () => {
    mockLibrary.setBrightnessAsync.mockImplementation(async () => {
      throw new Error('no window');
    });
    await mount();
    await openBelt();
    await sun('Move', yAt(0.7));
    const before = restores();
    await sun('Move', yAt(0.5));
    expect(restores()).toBeGreaterThan(before);
    expect(has('ride-brightness-belt')).toBe(false);
    expect(sunLabel()).toBe('Jasność ekranu, niedostępna');
    expect(find('ride-brightness-button').props.onStartShouldSetResponder()).toBe(false);
    expect(has('active-ride-screen')).toBe(true);
    await press('ride-pause-button');
    expect(onPause).toHaveBeenCalledTimes(1);
  });

  test('reading fails: the outline and no error', async () => {
    mockLibrary.getSystemBrightnessModeAsync.mockImplementation(async () => {
      throw new Error('no setting');
    });
    await mount();
    await openBelt();
    expect(has('ride-brightness-belt')).toBe(true);
    expect(shownValue()).toBe(' ');
    expect(has('ride-brightness-knob')).toBe(true);
    expect(sets()).toBe(0);
  });
});

describe('accessibility', () => {
  test('a screen reader opens it, steps by 10 % and closes it itself', async () => {
    screenReader = true;
    await mount();
    expect(sunLabel()).toBe('Jasność ekranu, automatyczna');
    expect(find('ride-brightness-button').props.accessibilityRole).toBe('adjustable');
    await action('increment'); // from the 70 % of the phone
    expect(lastSet()).toBeCloseTo(0.8, 5);
    await action('decrement');
    await action('decrement');
    expect(lastSet()).toBeCloseTo(0.6, 5);
    expect(sunLabel()).toBe('Jasność ekranu, 60%');
    await action('activate');
    await pass(60_000);
    expect(has('ride-brightness-belt')).toBe(true);
    expect(has('ride-brightness-auto')).toBe(true);
    await press('ride-brightness-close');
    await pass(400);
    expect(has('ride-brightness-belt')).toBe(false);
  });

  test('English', async () => {
    act(() => useI18n.getState().setLocale('en'));
    await mount();
    expect(sunLabel()).toBe('Screen brightness, automatic');
    expect(find('ride-brightness-button').props.accessibilityHint).toBe('Hold to set the brightness.');
  });

  test('animations off: the belt is there and gone at once', async () => {
    reduceMotion = true;
    await mount();
    await openBelt();
    expect(has('ride-brightness-belt')).toBe(true);
    await sun('Release');
    await press('ride-brightness-backdrop');
    expect(has('ride-brightness-belt')).toBe(false);
  });

  test.each([
    [1, 'row'],
    [1.5, 'row'],
    [2, 'column'],
  ])('text at %s: the two buttons stand in a %s next to the sun', async (fontScale, direction) => {
    mockWindow = { ...mockWindow, fontScale };
    await mount();
    const pair = tree.root.findAll((n) => typeof n.props.onTouchStart === 'function')[0]!;
    expect(StyleSheet.flatten(pair.props.style as ViewStyle[]).flexDirection).toBe(direction);
    expect(has('ride-brightness-button') && has('ride-pause-button') && has('ride-stop-button')).toBe(true);
  });
});
