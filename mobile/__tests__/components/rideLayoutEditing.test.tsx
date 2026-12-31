/** The layout editor opened from the ride screen (#719, P4): the ways in and out, and what must not notice it. */
import 'react-native-gesture-handler/jestSetup';
import React from 'react';
import { AccessibilityInfo, AppState, BackHandler, Platform, StyleSheet } from 'react-native';
import { State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import TestRenderer, { act } from 'react-test-renderer';

let mockWindow = { width: 360, height: 800, scale: 3, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireActual('react-native').View }));
let mockGridOn = true;
jest.mock('../../src/ride/rideViews', () => ({
  get RIDE_GRID_ENABLED() {
    return mockGridOn;
  },
  RIDE_MAP_ENABLED: false,
}));
const mockStored = new Map<string, string>();
const mockSet = jest.fn((key: string, value: string) => void mockStored.set(key, value));
jest.mock('../../src/bootstrap/storage', () => ({
  getAppStorage: () => ({ getString: (key: string) => mockStored.get(key), set: mockSet }),
}));
/** What the phone answers when it is asked where it is; it switches nothing on. */
let mockSpeed = 0;
let mockLocation: () => Promise<object>;
jest.mock('expo-location', () => ({ getLastKnownPositionAsync: () => mockLocation() }));
/** Breaks the drawing of the editor. */
let mockBrokenEditor = false;
jest.mock('../../src/components/ride/layoutEditor/LayoutGrid', () => {
  const actual = jest.requireActual('../../src/components/ride/layoutEditor/LayoutGrid');
  return {
    ...actual,
    LayoutGrid: (props: object) => {
      if (mockBrokenEditor) throw new Error('drawing');
      return actual.LayoutGrid(props);
    },
  };
});
jest.mock('../../src/hooks/useBatteryPct', () => ({ useBatteryPct: () => 76 }));
jest.mock('../../src/hooks/useGpsQuality', () => ({ useGpsQuality: () => 'good' }));
let mockLocationOff = true;
jest.mock('../../src/services/locationPermission', () => ({ isLocationSwitchedOff: async () => mockLocationOff }));
jest.mock('expo-brightness', () => ({
  BrightnessMode: { AUTOMATIC: 1, MANUAL: 2 },
  getSystemBrightnessModeAsync: async () => 2,
  getBrightnessAsync: async () => 0.7,
  setBrightnessAsync: async () => undefined,
  restoreSystemBrightnessAsync: async () => undefined,
}));
jest.mock('expo', () => ({ requireOptionalNativeModule: () => ({}), isRunningInExpoGo: () => false }));
// The stored route has its own tests (routeGuide*, guideRoute*): none here.
jest.mock('../../src/services/guideRouteStore', () => ({ loadGuideRoute: async () => null }));
jest.mock('../../src/theme/useAlpineFonts', () => ({ useAlpineFonts: () => undefined }));
jest.mock('../../src/services/HapticService', () => ({ HapticService: { trigger: jest.fn() } }));
jest.mock('../../src/services/VoiceCueService', () => ({
  VoiceCueService: { setLanguage: jest.fn(), setEnabled: jest.fn(), speak: jest.fn(async () => undefined) },
}));
jest.mock('../../src/services/RiderPreferencesService', () => ({
  RiderPreferencesService: { isVoiceCuesEnabled: () => false },
}));

import { RideNumbers } from '../../src/components/ride/alpine/RideNumbers';
import { OPEN_HOLD_MS } from '../../src/components/ride/brightness/useBrightnessBelt';
import { NOTICE_MS } from '../../src/components/ride/layoutEditor/LayoutNotice';
import { STOP_HOLD_MS } from '../../src/components/ride/useHoldToEnd';
import { useI18n } from '../../src/i18n/useI18n';
import { useLayoutNotice } from '../../src/ride/layoutNotice';
import { parseScreenLayout, serializeScreenLayout, type Field } from '../../src/ride/screenLayout';
import { RideAlpine } from '../../src/screens/alpine/RideAlpine';
import { setActiveGpsOwner } from '../../src/services/gpsOwner';
import { ALPINE_NIGHT_RIDE } from '../../src/theme/alpineIvory';

/** The layout of the signed-in account (#471). */
const SCREEN_LAYOUT_STORAGE_KEY = 'ride_screen_layout_1';
type Props = React.ComponentProps<typeof RideAlpine>;
const ACTIONS = { onPause: jest.fn(), onResume: jest.fn(), onStop: jest.fn(), onBackToToday: jest.fn() };
const COLUMN = 360;
const NOT_NOW = 'Układ zmienisz na postoju albo na pauzie.';
const SAVED = 'Ruszasz. Edycja zamknięta, zmiany są zapisane.';
const UNCHANGED = 'Ruszasz. Edycja zamknięta.';
const small = (...data: Field['data'][]): Field[] => data.map((d) => ({ data: d, size: 'small' }));
const save = (...screens: Field[][]) =>
  mockStored.set(SCREEN_LAYOUT_STORAGE_KEY, serializeScreenLayout({ screens: screens.map((fields) => ({ fields })) }));

let ride = 0;
let RIDING: Props;
let tree: TestRenderer.ReactTestRenderer;
const mount = (props: Partial<Props> = {}) =>
  act(async () => {
    tree = TestRenderer.create(<RideAlpine {...RIDING} {...props} />);
  });
const update = (props: Partial<Props> = {}) => act(async () => tree.update(<RideAlpine {...RIDING} {...props} />));
const pass = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
/** Long enough for the phone to be sure. */
const stand = async () => {
  mockSpeed = 0;
  await pass(12_000);
};
const move = async () => {
  mockSpeed = 6;
  await pass(6_000);
};
const all = (testID: string) => tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === testID);
const find = (testID: string) => tree.root.findAllByProps({ testID })[0]!;
const press = (testID: string) => act(async () => void find(testID).props.onPress({ nativeEvent: {} }));
const hold = (testID = 'ride-speed') => act(async () => void find(testID).props.onLongPress({ nativeEvent: {} }));
const holdEnd = async (testID: string) => {
  await act(async () => void find(testID).props.onPressIn());
  await pass(STOP_HOLD_MS);
};
/** The app goes behind or the screen off, and comes back after `ms`. */
let appState: ((state: string) => void)[];
const away = async (ms: number, meanwhile: () => void = () => undefined) => {
  const now = (state: string) =>
    act(async () => {
      AppState.currentState = state as never;
      appState.forEach((listener) => listener(state));
    });
  await now('background');
  await pass(ms);
  meanwhile();
  await now('active');
};
/** Makes the field wide: a finished change of the draft. */
const change = async (data = 'distance') => {
  await act(async () => undefined); // the gestures get the present layout
  await act(async () => {
    fireGestureHandler(getByGestureTestId(`layout-resize-${data}`), [
      { state: State.BEGAN },
      { state: State.ACTIVE, translationX: 0, translationY: 0 },
      { state: State.END, translationX: 130, translationY: 0 },
    ]);
  });
};
const editor = () => all('layout-editor').length + all('layout-question').length + all('layout-field-panel').length > 0;
const hasGrid = () => all('ride-grid').length === 1 && !editor();
const notice = () => {
  const shown = tree.root.findAllByProps({ testID: 'layout-notice' })[0];
  return shown && (shown.findAll((n) => typeof n.props.children === 'string')[0]!.props.children as string);
};
const sizes = () => parseScreenLayout(mockStored.get(SCREEN_LAYOUT_STORAGE_KEY)).screens[0]!.fields.map((f) => `${f.data}:${f.size}`);
/** The listeners of the system "Back", the newest last. */
let backs: (() => unknown)[];

beforeEach(() => {
  jest.useFakeTimers({ now: Date.parse('2026-12-24T10:00:00Z') });
  jest.clearAllMocks();
  jest.replaceProperty(Platform, 'OS', 'android');
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
  jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  appState = [];
  AppState.currentState = 'active';
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_type: string, listener: (state: string) => void) => {
    appState.push(listener);
    return { remove: () => void (appState = appState.filter((one) => one !== listener)) };
  }) as never);
  backs = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, listener) => {
    const own = () => listener();
    backs.push(own);
    return { remove: () => void (backs = backs.filter((one) => one !== own)) };
  });
  mockWindow = { width: COLUMN, height: 800, scale: 3, fontScale: 1 };
  mockGridOn = true;
  mockBrokenEditor = false;
  mockSpeed = 0;
  mockLocation = async () => ({
    coords: { latitude: 52, longitude: 21, accuracy: 5, speed: mockSpeed },
    timestamp: Date.now(),
  });
  setActiveGpsOwner(1);
  mockStored.clear();
  save(small('speed', 'distance'), small('clock', 'time'));
  useLayoutNotice.setState({ notice: null });
  act(() => useI18n.getState().setLocale('pl'));
  ride += 1;
  RIDING = {
    isRecording: true, rideId: `ride-${ride}`, gpsSignal: true, liveSpeed: 0, liveDistanceKm: 19.6,
    liveElapsedS: 2538, liveCoord: [21, 52], ...ACTIONS,
  };
});
afterEach(async () => {
  act(() => tree.unmount());
  jest.restoreAllMocks();
  jest.useRealTimers();
});
const untouched = () => Object.values(ACTIONS).forEach((action) => expect(action).not.toHaveBeenCalled());

describe('the way in', () => {
  test('a field held for 0.6 s; no button for a screen reader, which has "Change data"', async () => {
    await mount({ isPaused: true });
    expect(find('ride-speed').props).toMatchObject({
      delayLongPress: 600, focusable: false, accessibilityActions: [{ name: 'edit', label: 'Zmień dane' }],
    });
    expect(all('ride-speed')[0]!.props.accessibilityRole).toBeUndefined();
    await act(async () => find('ride-speed').props.onAccessibilityAction({ nativeEvent: { actionName: 'edit' } }));
    expect(editor()).toBe(true);
    untouched();
  });

  test.each<[string, Partial<Props>, () => Promise<void>, boolean]>([
    ['paused', { isPaused: true }, async () => undefined, true],
    ['standing', {}, stand, true],
    ['riding', {}, move, false],
    ['when nothing is known yet', {}, async () => undefined, false],
    ['after a silence of the phone', {}, async () => {
      await stand();
      mockLocation = () => Promise.reject(new Error('off'));
      await pass(8_000);
    }, false],
    ['when asking the phone fails in the timer', {}, async () => {
      await stand();
      mockLocation = () => {
        throw new Error('gone');
      };
      await pass(2_000);
    }, false],
  ])('%s', async (_name, props, before, opens) => {
    await mount(props);
    await before();
    await hold();
    expect([editor(), hasGrid(), notice()]).toEqual(opens ? [true, false, undefined] : [false, true, NOT_NOW]);
    expect(mockSet).not.toHaveBeenCalled();
    untouched();
  });

  test('on pause the fields keep the values of the ride: it is not "no ride"', async () => {
    await mount({ isPaused: true });
    await hold();
    const field = () => find('layout-field-distance').props.accessibilityLabel as string;
    expect(field()).toBe('Dystans, 19,6 km, Małe');
    // Another screen over the ride has the system "Back" for itself; the editor waits under it.
    await update({ isPaused: true, visible: false });
    expect(backs).toHaveLength(0);
    await update({ isPaused: true });
    expect([field(), backs.length]).toEqual(['Dystans, 19,6 km, Małe', 1]);
  });

  test('the message stays for 5 s, is read aloud, and a new attempt starts its time again', async () => {
    await mount({ night: true });
    await hold();
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(NOT_NOW);
    expect(StyleSheet.flatten(all('layout-notice')[0]!.props.style)).toMatchObject({ backgroundColor: ALPINE_NIGHT_RIDE.speedFace });
    await pass(NOTICE_MS - 1000);
    await update({ liveElapsedS: 2542 });
    await hold();
    await pass(NOTICE_MS - 1000);
    expect(notice()).toBe(NOT_NOW);
    await pass(1000);
    expect(notice()).toBeUndefined();
  });

  test('the message of one ride is never shown in another, nor while STOP is under way', async () => {
    await mount();
    await hold();
    await update({ isStopping: true });
    expect(notice()).toBeUndefined();
    await update({ rideId: `${RIDING.rideId}-next` });
    expect(notice()).toBeUndefined();
  });

  test('the editor begins on the screen of the held field, and the grid comes back on it', async () => {
    await mount({ isPaused: true });
    await act(async () => find('ride-grid-pager').props.onScroll({ nativeEvent: { contentOffset: { x: COLUMN, y: 0 } } }));
    await hold('ride-metric-clock');
    expect(JSON.stringify(tree.toJSON())).toContain('Ekran 2 z 2');
    await press('layout-cancel');
    expect(hasGrid()).toBe(true);
    expect(find('ride-grid-dots').props.accessibilityLabel).toBe('Ekran 2 z 2');
  });

  test('that screen taken away in the editor: the grid opens on the last one there is', async () => {
    await mount({ isPaused: true });
    await act(async () => find('ride-grid-pager').props.onScroll({ nativeEvent: { contentOffset: { x: COLUMN, y: 0 } } }));
    await hold('ride-metric-clock');
    await press('layout-remove-screen');
    await press('layout-confirm');
    await press('layout-done');
    expect(all('ride-speed')).toHaveLength(1);
    expect(all('ride-grid-dots')).toHaveLength(0);
  });

  test('not while the brightness belt is open and not while the ride is being ended', async () => {
    await mount({ isPaused: true });
    const touch = { nativeEvent: { pageX: 40, pageY: 700, locationY: 32 } };
    await act(async () => void find('ride-brightness-button').props.onResponderGrant(touch));
    await pass(OPEN_HOLD_MS);
    expect(find('ride-speed').props.onLongPress).toBeUndefined();
    await update({ isPaused: true, isStopping: true });
    expect(find('ride-speed').props).toMatchObject({ onLongPress: undefined, accessibilityActions: undefined });
  });
});

describe('the way out', () => {
  test('"Done" saves and the grid has the new layout at once', async () => {
    await mount({ isPaused: true });
    await hold();
    await change();
    await press('layout-done');
    expect(hasGrid()).toBe(true);
    expect(sizes()).toEqual(['speed:small', 'distance:wide']);
    expect(StyleSheet.flatten(all('ride-metric-distance')[0]!.props.style)).toMatchObject({ width: COLUMN * 0.91 });
    untouched();
  });

  test('the system "Back" closes the editor, after asking, and not the ride', async () => {
    await mount({ isPaused: true });
    expect(backs).toHaveLength(0);
    await hold();
    await change();
    const back = () => act(async () => expect(backs[backs.length - 1]!()).toBe(true));
    await back();
    expect(all('layout-question')).toHaveLength(1);
    await back();
    expect(all('layout-editor')).toHaveLength(1);
    await back();
    await press('layout-confirm');
    expect(hasGrid()).toBe(true);
    expect(backs).toHaveLength(0); // the next one is for the app again
    expect(mockSet).not.toHaveBeenCalled();
    untouched();
  });

  test('"Pause" leaves the editor and its changes', async () => {
    await mount();
    await stand();
    await hold();
    await change();
    await press('ride-pause-button');
    expect(ACTIONS.onPause).toHaveBeenCalledTimes(1);
    await update({ isPaused: true });
    await pass(20_000);
    expect(editor()).toBe(true);
    await press('layout-done');
    expect(sizes()).toEqual(['speed:small', 'distance:wide']);
  });

  test('"Resume", also from the notification, saves the finished changes and closes', async () => {
    await mount({ isPaused: true });
    await hold();
    await change();
    // From the notification nothing on the screen is touched: only the ride changes.
    await update({ isPaused: false });
    expect([hasGrid(), notice(), sizes()]).toEqual([true, SAVED, ['speed:small', 'distance:wide']]);
    expect(StyleSheet.flatten(all('ride-metric-distance')[0]!.props.style)).toMatchObject({ width: COLUMN * 0.91 });
    await pass(NOTICE_MS);
    expect(notice()).toBeUndefined();
    untouched();
  });

  test('moving off after a stop does the same; standing again does not open it', async () => {
    await mount();
    await stand();
    await hold();
    await change();
    await pass(10_000);
    expect(editor()).toBe(true);
    await move();
    expect([hasGrid(), sizes()]).toEqual([true, ['speed:small', 'distance:wide']]);
    await stand();
    expect(hasGrid()).toBe(true);
  });

  // Tester, U1: nobody asked the phone in the meantime, which is no proof of riding.
  test.each([30_000, 600_000])('the screen off for %i ms while standing: the editor and its changes are still there', async (ms) => {
    await mount();
    await stand();
    await hold();
    await change();
    await away(ms);
    expect([editor(), notice()]).toEqual([true, undefined]);
    await pass(20_000);
    expect([editor(), notice()]).toEqual([true, undefined]);
    expect(mockSet).not.toHaveBeenCalled();
    await press('layout-done');
    expect(sizes()).toEqual(['speed:small', 'distance:wide']);
    // And a field can be held right after another such return.
    await away(ms);
    await hold();
    expect([editor(), notice()]).toEqual([true, undefined]);
    untouched();
  });

  test('back from the screen off while riding: closed at once, with the changes saved', async () => {
    await mount();
    await stand();
    await hold();
    await change();
    await away(30_000, () => (mockSpeed = 6));
    expect([hasGrid(), notice(), sizes()]).toEqual([true, SAVED, ['speed:small', 'distance:wide']]);
    untouched();
  });

  test('back while standing, then moving off: closed as always', async () => {
    await mount();
    await stand();
    await hold();
    await away(30_000);
    await move();
    expect([hasGrid(), notice()]).toEqual([true, UNCHANGED]);
  });

  test('back, but the phone does not say where it is: closed after 5 s', async () => {
    await mount();
    await stand();
    await hold();
    await away(30_000, () => (mockLocation = () => Promise.reject(new Error('off'))));
    expect(editor()).toBe(true);
    await pass(8_000);
    expect(hasGrid()).toBe(true);
  });

  test('covered by another screen while standing: the editor waits under it', async () => {
    await mount();
    await stand();
    await hold();
    await update({ visible: false });
    await pass(30_000);
    await update();
    await pass(2_000);
    expect([editor(), notice()]).toEqual([true, undefined]);
  });

  test('a screen reader hears that the editor opened and where it is after every quiet way out', async () => {
    const said = jest.mocked(AccessibilityInfo.announceForAccessibility);
    await mount({ isPaused: true });
    for (const out of [
      () => press('layout-cancel'),
      () => press('layout-done'),
      () => act(async () => void backs[backs.length - 1]!()),
    ]) {
      said.mockClear();
      await hold();
      expect(said.mock.calls).toEqual([['Ekran jazdy']]);
      await update({ isPaused: true, liveElapsedS: 2539 }); // said once
      await out();
      expect(said.mock.calls).toEqual([['Ekran jazdy'], ['Jazda']]);
    }
  });

  test('a layout that could not be saved: the message says so, the former one stays', async () => {
    await mount({ isPaused: true });
    await hold();
    await change();
    mockSet.mockImplementationOnce(() => {
      throw new Error('full');
    });
    await update({ isPaused: false });
    expect([hasGrid(), notice()]).toEqual([true, `${UNCHANGED} Nie udało się zapisać układu.`]);
    expect(sizes()).toEqual(['speed:small', 'distance:small']);
  });

  test.each<[string, () => Promise<void>]>([
    ['with changes', async () => undefined],
    ['with the question about them open', async () => {
      await press('layout-cancel');
      expect(all('layout-question')).toHaveLength(1);
    }],
    ['in the panel of a field', async () => press('layout-field-speed')],
  ])('STOP is at once, waits for nothing and saves nothing: %s', async (_name, before) => {
    await mount({ isPaused: true });
    await hold();
    await change();
    await before();
    await holdEnd('ride-paused-stop');
    expect(ACTIONS.onStop).toHaveBeenCalledTimes(1);
    act(() => tree.update(<RideAlpine {...RIDING} isPaused isStopping />));
    expect([editor(), hasGrid()]).toEqual([false, true]);
    expect(find('ride-ending')).toBeDefined();
    // It failed: the ride screen as before the edit, and it can be ended again.
    await update({ isPaused: true, failedAction: 'stop' });
    expect([hasGrid(), notice(), find('ride-stop-failed') !== undefined]).toEqual([true, undefined, true]);
    expect(mockSet).not.toHaveBeenCalled();
    await holdEnd('ride-paused-stop');
    expect(ACTIONS.onStop).toHaveBeenCalledTimes(2);
  });

  test('a STOP that fails before the screen is drawn again closes it as well', async () => {
    await mount({ isPaused: true });
    await hold();
    await change();
    await holdEnd('ride-paused-stop');
    await update({ isPaused: true, failedAction: 'stop' });
    expect([hasGrid(), ACTIONS.onStop.mock.calls.length]).toEqual([true, 1]);
    expect(mockSet).not.toHaveBeenCalled();
  });

  test.each<[string, () => Partial<Props>]>([
    ['the end of the ride', () => ({ isRecording: false, isPaused: false, rideId: null })],
    ['another ride', () => ({ isPaused: true, rideId: `${RIDING.rideId}-next` })],
    ['STOP not from this screen', () => ({ isPaused: true, isStopping: true })],
  ])('%s closes it without saving', async (_name, next) => {
    await mount({ isPaused: true });
    await hold();
    await change();
    await update(next());
    expect(editor()).toBe(false);
    await update({ isPaused: true });
    expect(editor()).toBe(false);
    expect(mockSet).not.toHaveBeenCalled();
  });

  test('the account that signs out takes the screen away: nothing is asked or saved', async () => {
    await mount({ isPaused: true });
    await hold();
    await change();
    act(() => tree.unmount());
    await pass(NOTICE_MS);
    expect(mockSet).not.toHaveBeenCalled();
    await mount({ isPaused: true });
    expect(hasGrid()).toBe(true);
  });
});

describe('a failure of the editor gives the ride screen back, with the grid', () => {
  const FAILED = 'Edytor zamknął się po błędzie. Zostaje ostatni zapisany układ.';
  const paths: Record<string, () => Promise<void>> = {
    'while it is drawn first': async () => {
      mockBrokenEditor = true;
      await hold();
    },
    'while it is drawn again': async () => {
      await hold();
      await change();
      mockBrokenEditor = true;
      await update({ isPaused: true, liveElapsedS: 2539 });
    },
    'in a gesture': async () => {
      await hold();
      const held = getByGestureTestId('layout-move-distance') as unknown as { handlers: { onUpdate: (e: unknown) => void } };
      await act(async () => held.handlers.onUpdate(undefined));
    },
  };

  test.each(Object.keys(paths))('%s', async (path) => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined); // React tells about every caught one
    await mount({ isPaused: true });
    const stop = all('ride-paused-stop')[0];
    await paths[path]!();
    expect([hasGrid(), notice(), tree.root.findAllByType(RideNumbers).length]).toEqual([true, FAILED, 0]);
    // Neither the layout nor the note that the grid failed.
    expect(mockSet).not.toHaveBeenCalled();
    expect(all('ride-paused-stop')[0]).toBe(stop);
    await holdEnd('ride-paused-stop');
    expect(ACTIONS.onStop).toHaveBeenCalledTimes(1);
    mockBrokenEditor = false;
    await hold();
    expect(editor()).toBe(true);
  });
});

describe('the buttons of the ride', () => {
  type Node = { type: string; props: { style?: never; testID?: string }; children: Node[] };
  const styleOf = (node: Node) => StyleSheet.flatten(node.props.style) as object | undefined;
  /** All that decides where they stand: what is around them, and that only what is above gives way. */
  const frame = () => {
    const screen = tree.toJSON() as unknown as Node;
    const box = screen.children[0]!.children[0]!;
    const [scroll, ...below] = box.children;
    return {
      around: [styleOf(screen), styleOf(screen.children[0]!), styleOf(box)],
      scroll: [scroll!.type, styleOf(scroll!)],
      below: JSON.stringify(below),
    };
  };
  /** The scrolled part is exactly as high as its frame, so the fields scroll and "Done" stays. */
  const content = () => StyleSheet.flatten(tree.root.findAll((n) => n.props.contentContainerStyle && n.props.scrollEnabled !== undefined)[0]!.props.contentContainerStyle);

  test.each([1, 2])('neither move nor change while editing, text x%i', async (fontScale) => {
    mockWindow = { ...mockWindow, fontScale };
    await mount({ isPaused: true });
    const before = frame();
    const buttons = ['ride-brightness-button', 'ride-paused-resume', 'ride-paused-stop'].map((id) => all(id)[0]);
    expect(before.scroll).toEqual(['RCTScrollView', { flex: 1 }]);
    expect(buttons.every(Boolean)).toBe(true);
    const same = () => {
      expect(frame()).toEqual(before);
      expect(['ride-brightness-button', 'ride-paused-resume', 'ride-paused-stop'].map((id) => all(id)[0])).toEqual(buttons);
    };
    await hold();
    same();
    expect(content()).toMatchObject({ flexGrow: 1, flexShrink: 1, flexBasis: 0 });
    await change();
    await press('layout-field-speed');
    same();
    await press('layout-back');
    await press('layout-cancel');
    same();
    await press('layout-confirm');
    same();
    expect(content()).not.toHaveProperty('flexBasis');
  });
});

describe('points that wait to be sent, with the editor open (Tester, U2)', () => {
  const inside = (outer: string, inner: string) => find(outer).findAll((n) => typeof n.type === 'string' && n.props.testID === inner).length;
  const send = () => tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'gps-recovery');

  test.each([1, 2])('they scroll with the fields, so "Cancel", "Done" and the ride buttons keep their places, text x%i', async (fontScale) => {
    mockWindow = { width: 360, height: 640, scale: 3, fontScale };
    await mount({ isPaused: true, gpsRecoveryVisible: true });
    expect(send()).toHaveLength(1);
    await hold();
    expect(send()).toHaveLength(1);
    expect(find('layout-scroll').findAll((n) => n === send()[0])).toHaveLength(1);
    // Neither of the rows is in what scrolls, and nothing else stands between them.
    expect([inside('layout-scroll', 'layout-bar'), inside('layout-scroll', 'ride-paused-stop')]).toEqual([0, 0]);
    expect(all('layout-editor')[0]!.children).toHaveLength(2);
    await press('layout-cancel');
    expect([hasGrid(), send().length]).toEqual([true, 1]);
  });
});

describe('the message about the location, with the editor open (Tester)', () => {
  const inside = (outer: string, inner: string) => find(outer).findAll((n) => typeof n.type === 'string' && n.props.testID === inner).length;
  const said = () => all('ride-location-services');

  test('it scrolls with the fields: "Cancel", "Done" and the ride buttons stay outside, at 360x800 and text x2', async () => {
    mockWindow = { width: 360, height: 800, scale: 3, fontScale: 2 };
    await mount({ isPaused: true, locationProblem: 'services', gpsRecoveryVisible: true });
    expect(said()).toHaveLength(1);
    await hold();
    expect(said()).toHaveLength(1);
    expect(inside('layout-scroll', 'ride-location-services')).toBe(1);
    expect([inside('layout-scroll', 'layout-bar'), inside('layout-scroll', 'ride-paused-stop')]).toEqual([0, 0]);
    expect(all('layout-editor')[0]!.children).toHaveLength(2);
    // Above the points that wait, as on the ride screen.
    const order = find('layout-scroll')
      .findAll((n) => typeof n.type === 'string' && ['ride-location-services', 'gps-recovery'].includes(n.props.testID))
      .map((n) => n.props.testID);
    expect(order).toEqual(['ride-location-services', 'gps-recovery']);
    await press('layout-cancel');
    expect([hasGrid(), said().length]).toEqual([true, 1]);
  });

  test('once solved it does not come back on the way into the editor or out of it', async () => {
    mockLocationOff = true;
    await mount({ isPaused: true, locationProblem: 'services' });
    mockLocationOff = false;
    await away(1_000);
    expect(said()).toHaveLength(0);
    await hold();
    expect(said()).toHaveLength(0);
    await press('layout-cancel');
    expect(said()).toHaveLength(0);
    mockLocationOff = true;
  });
});

describe('the message of the editor', () => {
  test('a failure to draw it shows nothing and takes nothing else away', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await mount({ isPaused: true });
    const stop = all('ride-paused-stop')[0];
    // Not a text: React refuses to draw it.
    await act(async () => useLayoutNotice.setState({ notice: { rideId: RIDING.rideId!, text: { broken: true } as never } }));
    expect([notice(), hasGrid()]).toEqual([undefined, true]);
    expect(all('ride-paused-stop')[0]).toBe(stop);
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('[RIDE] layout notice off'), expect.anything());
    await holdEnd('ride-paused-stop');
    expect(ACTIONS.onStop).toHaveBeenCalledTimes(1);
  });
});

describe('"Set up ride screen" on pause', () => {
  const onSetUpScreen = jest.fn();
  const button = () => all('ride-set-up-screen')[0];
  /** What is below the scrolled part, and its frame: the button must not move any of it by a point. */
  const below = () => {
    type Node = { props: { style?: never }; children: Node[] };
    const box = (tree.toJSON() as unknown as Node).children[0]!.children[0]!;
    return [StyleSheet.flatten(box.props.style), StyleSheet.flatten(box.children[0]!.props.style), JSON.stringify(box.children.slice(1))];
  };

  test.each([1, 2])('stands above the fields and moves nothing below, text x%i (#828)', async (fontScale) => {
    mockWindow = { ...mockWindow, fontScale };
    await mount({ isPaused: true });
    const without = below();
    const stop = all('ride-paused-stop')[0];
    expect(button()).toBeUndefined();
    await update({ isPaused: true, onSetUpScreen });
    expect(button()!.props.accessibilityLabel).toBe('Ustaw ekran jazdy');
    expect(StyleSheet.flatten(button()!.props.style)).toMatchObject({ minHeight: 48 });
    expect(below()).toEqual(without);
    expect(all('ride-paused-stop')[0]).toBe(stop);
    expect(find('ride-grid').findAllByProps({ testID: 'ride-set-up-screen' })).toHaveLength(0);
    await press('ride-set-up-screen');
    expect(onSetUpScreen).toHaveBeenCalledTimes(1);
    untouched();
  });

  test('only the pause decides: not standing, not while the ride is being ended or the layout edited', async () => {
    await mount({ onSetUpScreen });
    await stand();
    expect(button()).toBeUndefined();
    await update({ onSetUpScreen, isPaused: true });
    expect(button()).toBeDefined();
    await hold();
    expect([editor(), button()]).toEqual([true, undefined]);
    await press('layout-cancel');
    expect(button()).toBeDefined();
    await update({ onSetUpScreen, isPaused: true, isStopping: true });
    expect(button()).toBeUndefined();
  });

  test('is there with the fixed fields too, after the grid failed', async () => {
    await mount({ onSetUpScreen, isPaused: true });
    await act(async () => find('ride-grid-pager').props.onScroll({}));
    expect(tree.root.findAllByType(RideNumbers)).toHaveLength(1);
    expect(button()).toBeDefined();
  });
});

describe('with the grid switched off the rider sees no change', () => {
  test.each<Partial<Props>>([{}, { isPaused: true }])('%j', async (props) => {
    mockGridOn = false;
    const asked = jest.fn(mockLocation);
    mockLocation = asked;
    useLayoutNotice.setState({ notice: { rideId: RIDING.rideId!, text: SAVED } });
    await mount({ ...props, onSetUpScreen: jest.fn() });
    await stand();
    expect(tree.root.findAllByType(RideNumbers)).toHaveLength(1);
    expect(all('ride-set-up-screen')).toHaveLength(0);
    expect(tree.root.findAll((n) => n.props.onLongPress || n.props.accessibilityActions?.some((a: { name: string }) => a.name === 'edit'))).toEqual([]);
    expect(JSON.stringify(tree.toJSON())).not.toMatch(/layout-|ride-grid/);
    expect(asked).not.toHaveBeenCalled();
    expect(backs).toHaveLength(0);
  });
});
