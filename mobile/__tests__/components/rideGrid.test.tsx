/** The rider's own fields on the ride screen (#719, P2), with the constant switched on: values, screens, failures. */
import 'react-native-gesture-handler/jestSetup';
import React from 'react';
import { AccessibilityInfo, AppState, Platform, StyleSheet, Text } from 'react-native';
import { getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import TestRenderer, { act } from 'react-test-renderer';

let mockWindow = { width: 360, height: 800, scale: 3, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View };
});
let mockMapInApp = false;
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: jest.fn() }), useIsFocused: () => true }));
jest.mock('../../src/ride/rideViews', () => ({
  RIDE_GRID_ENABLED: true,
  get RIDE_MAP_ENABLED() {
    return mockMapInApp;
  },
}));
let mockStored: Map<string, string>;
let mockStorage: () => { getString: (key: string) => string | undefined; set: (key: string, value: string) => void };
jest.mock('../../src/bootstrap/storage', () => ({ getAppStorage: () => mockStorage() }));
let mockBattery: () => Promise<number>;
let mockBatteryListeners: ((event: unknown) => void)[];
jest.mock('expo-battery', () => ({
  getBatteryLevelAsync: () => mockBattery(),
  addBatteryLevelListener: (listener: (event: unknown) => void) => {
    mockBatteryListeners.push(listener);
    return { remove: () => undefined };
  },
}));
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
jest.mock('../../src/hooks/useGpsQuality', () => ({ useGpsQuality: () => 'good' }));
jest.mock('../../src/services/HapticService', () => ({ HapticService: { trigger: jest.fn() } }));
jest.mock('../../src/services/VoiceCueService', () => ({
  VoiceCueService: { setLanguage: jest.fn(), setEnabled: jest.fn(), speak: jest.fn(async () => undefined) },
}));
jest.mock('../../src/services/RiderPreferencesService', () => ({
  RiderPreferencesService: { isVoiceCuesEnabled: () => true },
}));

import { RideNumbers } from '../../src/components/ride/alpine/RideNumbers';
import { RideGrid } from '../../src/components/ride/grid/RideGrid';
import { OPEN_HOLD_MS } from '../../src/components/ride/brightness/useBrightnessBelt';
import { forgetRideBrightness } from '../../src/components/ride/brightness/useRideBrightness';
import { DRAWN_PADDING } from '../../src/components/ride/grid/fieldSizes';
import { STOP_HOLD_MS } from '../../src/components/ride/useHoldToEnd';
import { useI18n } from '../../src/i18n/useI18n';
import { UnsentNotice } from '../../src/presentation/alpine/AppParts';
import { SCREEN_LAYOUT_STORAGE_KEY, createDefaultScreenLayout, serializeScreenLayout, type Field } from '../../src/ride/screenLayout';
import { RideAlpine } from '../../src/screens/alpine/RideAlpine';
import { VoiceCueService } from '../../src/services/VoiceCueService';
import { ALPINE_NIGHT_RIDE } from '../../src/theme/alpineIvory';

type Props = React.ComponentProps<typeof RideAlpine>;
const onPause = jest.fn();
const onResume = jest.fn();
const onStop = jest.fn();
let ride = 0;
let RIDING: Props;
const COLUMN = 360;

const small = (...data: Field['data'][]): Field[] => data.map((d) => ({ data: d, size: 'small' }));
const MAP: Field = { data: 'map', size: 'large' };
/** Two screens with fields for the finger to move between. */
const saveTwo = () => save(small('speed', 'distance'), small('avgSpeed', 'elevation'));
const save = (...screens: Field[][]) =>
  mockStored.set(SCREEN_LAYOUT_STORAGE_KEY, serializeScreenLayout({ screens: screens.map((fields) => ({ fields })) }));

let tree: TestRenderer.ReactTestRenderer;
let appState: ((state: string) => void)[];
const mount = async (props: Partial<Props> = {}) => {
  await act(async () => {
    tree = TestRenderer.create(<RideAlpine {...RIDING} {...props} />);
  });
};
const unmount = () => act(() => tree.unmount());
const update = (props: Partial<Props>) => act(async () => tree.update(<RideAlpine {...RIDING} {...props} />));
const pass = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
const all = (testID: string) => tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === testID);
const find = (testID: string) => tree.root.findAllByProps({ testID })[0]!;
const label = (testID: string) => find(testID)?.props.accessibilityLabel as string | undefined;
const FIELDS = ['speed', 'metric-distance', 'metric-time', 'metric-average', 'metric-elevation', 'metric-clock', 'metric-battery'];
/** The names of the fields a test or a screen reader can find now. */
const shown = () => FIELDS.filter((name) => all(`ride-${name}`).length > 0);
const pager = () => find('ride-grid-pager');
const nativePager = () => pager().instance as { scrollTo: unknown };
const scroll = (handler: 'onScroll' | 'onMomentumScrollEnd', x: number) =>
  act(async () => void pager().props[handler]({ nativeEvent: { contentOffset: { x, y: 0 } } }));
const swipeTo = async (page: number) => {
  await scroll('onScroll', (page - 0.4) * COLUMN);
  await scroll('onMomentumScrollEnd', page * COLUMN);
};
const step = (actionName: string) =>
  act(async () => void find('ride-grid-dots').props.onAccessibilityAction({ nativeEvent: { actionName } }));
const hasGrid = () => all('ride-grid').length === 1;
const hasOldFields = () => tree.root.findAllByType(RideNumbers).length === 1;
const press = (testID: string) => act(async () => void find(testID).props.onPress());
const holdEnd = async (testID: string) => {
  await act(async () => void find(testID).props.onPressIn());
  await pass(STOP_HOLD_MS);
};

beforeEach(() => {
  jest.useFakeTimers({ now: Date.parse('2026-12-24T10:00:00Z') });
  jest.clearAllMocks();
  jest.replaceProperty(Platform, 'OS', 'android');
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
  jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  appState = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, listener: (state: string) => void) => {
    appState.push(listener);
    return { remove: () => (appState = appState.filter((one) => one !== listener)) };
  }) as never);
  mockWindow = { width: COLUMN, height: 800, scale: 3, fontScale: 1 };
  mockStored = new Map();
  mockStorage = () => ({
    getString: (key) => mockStored.get(key),
    set: (key, value) => void mockStored.set(key, value),
  });
  mockBattery = async () => 0.816;
  mockBatteryListeners = [];
  mockMapInApp = false;
  forgetRideBrightness();
  act(() => useI18n.getState().setLocale('pl'));
  ride += 1;
  RIDING = {
    isRecording: true, rideId: `ride-${ride}`, gpsSignal: true, liveSpeed: 31.4 / 3.6, liveDistanceKm: 19.6,
    liveElapsedS: 2538, liveCoord: [21, 52], liveElevationGainM: 183.6, onPause, onResume, onStop,
  };
});
afterEach(async () => {
  unmount();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('values', () => {
  test.each<Partial<Props>>([
    {}, { isPaused: true }, { isStopping: true }, { gpsSignal: false }, { liveCoord: null },
    { liveCoord: null, liveDistanceKm: 0, liveElapsedS: 0 }, { liveElapsedS: 30, liveDistanceKm: 0.1 },
    { unrecordedKm: 0.7 }, { unrecordedKm: 0.7, unrecordedS: 600 }, { stoppedS: 300, stoppedM: 120 },
  ])('the same as in the fixed fields, "—" included: %j', async (props) => {
    const words = (node: TestRenderer.ReactTestInstance | string): string =>
      typeof node === 'string' ? node : node.children.map(words).join('');
    // What is read aloud and what is seen.
    const read = () =>
      ['ride-speed', 'ride-metric-distance', 'ride-metric-time', 'ride-metric-average'].map((name) => [
        label(name), words(all(name)[0]!),
      ]);
    await mount({ ...props, rideId: null });
    expect(hasOldFields()).toBe(true);
    const fixed = read();
    unmount();
    await mount(props);
    expect(hasGrid()).toBe(true);
    expect(hasOldFields()).toBe(false);
    expect(read()).toEqual(fixed);
  });

  test('elevation, hour and battery; the time goes on every second', async () => {
    save(small('time', 'elevation', 'clock', 'battery'));
    await mount();
    expect(FIELDS.slice(4).map((name) => label(`ride-${name}`))).toEqual([
      'Przewyższenie: 184 m', expect.stringMatching(/^Godzina: \d\d:\d\d$/), 'Bateria: 82 %',
    ]);
    const time = () => find('ride-metric-time').findAllByType(Text)[1]!.props.children[0];
    expect(time()).toBe('00:42:18');
    await pass(2000);
    expect(time()).toBe('00:42:20');
    const before = label('ride-metric-clock');
    await pass(60_000);
    expect(label('ride-metric-clock')).not.toBe(before);
  });

  test('nothing measured yet and no battery level: dashes', async () => {
    save(small('speed', 'distance', 'avgSpeed', 'elevation', 'battery'));
    mockBattery = async () => -1;
    await mount({ liveCoord: null, liveDistanceKm: 0, liveElapsedS: 0, liveElevationGainM: 0 });
    expect(label('ride-speed')).toBe('Prędkość: Brak pomiaru');
    expect(['distance', 'average', 'elevation', 'battery'].map((name) => label(`ride-metric-${name}`))).toEqual([
      'Dystans: — km', 'Śr. prędkość: — km/h', 'Przewyższenie: — m', 'Bateria: — %',
    ]);
  });

  test('a damaged saved layout gives the default one', async () => {
    mockStored.set(SCREEN_LAYOUT_STORAGE_KEY, '{"version":1,"screens":[{"fields":[{"data":"map","size":"small"}]}]}');
    await mount();
    expect(shown()).toEqual(['speed', 'metric-distance', 'metric-time', 'metric-average']);
  });
});

describe('the default second screen without a map (decision of 24.12.2026)', () => {
  const untouched = () => JSON.stringify(tree.toJSON());

  test('one screen: no dots, nothing to swipe or to hear; nothing is written', async () => {
    await mount();
    expect(shown()).toEqual(['speed', 'metric-distance', 'metric-time', 'metric-average']);
    expect(all('ride-grid-dots')).toHaveLength(0);
    expect(pager().props.scrollEnabled).toBe(false);
    expect(untouched()).not.toMatch(/Ekran \d/);
    expect(mockStored.size).toBe(0);
  });

  test('the first screen changed by the rider: the second one is left out and stays saved', async () => {
    save(small('clock'), createDefaultScreenLayout().screens[1]!.fields);
    const saved = mockStored.get(SCREEN_LAYOUT_STORAGE_KEY);
    await mount();
    expect(shown()).toEqual(['metric-clock']);
    expect(all('ride-grid-dots')).toHaveLength(0);
    expect(mockStored.get(SCREEN_LAYOUT_STORAGE_KEY)).toBe(saved);
  });

  test('a version with a map shows it', async () => {
    mockMapInApp = true;
    await mount();
    expect(label('ride-grid-dots')).toBe('Ekran 1 z 2');
  });

  test('a second screen arranged by the rider shows, also with a map', async () => {
    save(small('clock'), [MAP, ...small('distance', 'speed')]);
    await mount();
    expect(label('ride-grid-dots')).toBe('Ekran 1 z 2');
  });
});

describe('screens', () => {
  test('a finger changes them; only the open one has names and is read aloud', async () => {
    save([{ data: 'speed', size: 'large' }, ...small('distance', 'time')], small('speed', 'avgSpeed'), small('battery'));
    await mount();
    expect(label('ride-grid-dots')).toBe('Ekran 1 z 3');
    expect(shown()).toEqual(['speed', 'metric-distance', 'metric-time']);
    await scroll('onScroll', 0.45 * COLUMN);
    expect(label('ride-grid-dots')).toBe('Ekran 1 z 3');
    await swipeTo(1);
    expect(label('ride-grid-dots')).toBe('Ekran 2 z 3');
    expect(shown()).toEqual(['speed', 'metric-average']);
    expect(all('ride-speed')).toHaveLength(1);
    const pages = pager().findAll((n) => typeof n.type === 'string' && n.props.importantForAccessibility !== undefined);
    expect(pages.map((n) => n.props.importantForAccessibility)).toEqual(['no-hide-descendants', 'auto', 'no-hide-descendants']);
    // Pulled over the edge.
    await scroll('onScroll', 3.4 * COLUMN);
    expect(shown()).toEqual(['metric-battery']);
  });

  test('a screen reader changes them with a swipe up or down, or with named actions', async () => {
    saveTwo();
    await mount();
    const actions = () =>
      (find('ride-grid-dots').props.accessibilityActions as { name: string; label?: string }[]).map((a) => a.label ?? a.name);
    expect(find('ride-grid-dots').props).toMatchObject({
      accessibilityRole: 'adjustable', accessibilityHint: 'Zmienia pola na ekranie jazdy.', accessibilityState: { disabled: false },
    });
    expect(actions()).toEqual(['increment', 'Następny ekran']);
    await step('previous');
    expect(label('ride-grid-dots')).toBe('Ekran 1 z 2');
    await step('next');
    expect(label('ride-grid-dots')).toBe('Ekran 2 z 2');
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenLastCalledWith('Ekran 2 z 2');
    expect(actions()).toEqual(['decrement', 'Poprzedni ekran']);
    await step('decrement');
    expect(label('ride-grid-dots')).toBe('Ekran 1 z 2');
    await step('increment');
    expect(shown()).toEqual(['metric-average', 'metric-elevation']);
  });

  test('one screen: no dots, nothing to swipe', async () => {
    save(small('speed'));
    await mount();
    expect(all('ride-grid-dots')).toHaveLength(0);
    expect(pager().props.scrollEnabled).toBe(false);
  });

  test('the map is only not drawn: the saved layout keeps it, and a screen with a map alone is not empty', async () => {
    save([MAP], [MAP, ...small('distance')]);
    const saved = mockStored.get(SCREEN_LAYOUT_STORAGE_KEY);
    await mount();
    expect(label('ride-grid-dots')).toBe('Ekran 1 z 2');
    expect(shown()).toEqual(['speed']);
    await swipeTo(1);
    expect(shown()).toEqual(['metric-distance']);
    expect(mockStored.get(SCREEN_LAYOUT_STORAGE_KEY)).toBe(saved);
    expect(JSON.stringify(tree.toJSON())).not.toContain('Mapa');
  });

  test('START and a restart open the first screen without a map; a pause does not change the screen', async () => {
    save([MAP, ...small('speed')], small('distance', 'time'), small('battery'));
    await mount();
    expect(shown()).toEqual(['metric-distance', 'metric-time']);
    expect(pager().props.contentOffset.x).toBe(COLUMN);
    await swipeTo(2);
    await update({ isPaused: true });
    await update({});
    expect(shown()).toEqual(['metric-battery']);
    await update({ rideId: `${RIDING.rideId}-next` }); // another ride on the mounted card
    expect(shown()).toEqual(['metric-distance', 'metric-time']);
    await swipeTo(2);
    unmount();
    await mount();
    expect(shown()).toEqual(['metric-distance', 'metric-time']);
  });

  test('the phone that forgot the opening place is told once more, and only when the width changes', async () => {
    save([MAP], small('distance'));
    const scrollTo = jest.fn();
    await mount();
    nativePager().scrollTo = scrollTo;
    await act(async () => pager().props.onContentSizeChange(2 * COLUMN, 500));
    await act(async () => pager().props.onContentSizeChange(2 * COLUMN, 400));
    expect(scrollTo.mock.calls).toEqual([[{ x: COLUMN, animated: false }]]);
  });

  test('without a map a second finger during a swipe changes nothing', async () => {
    saveTwo();
    await mount();
    const handlers = (id: string) => (getByGestureTestId(id) as unknown as { handlers: Record<string, (event: object) => void> }).handlers;
    await act(async () => handlers('ride-grid-swipe').onStart!({}));
    await act(async () => handlers('ride-map-pinch').onTouchesDown!({ numberOfTouches: 2 }));
    expect(pager().props.scrollEnabled).toBe(true);
  });

  describe('a swipe taken away under the finger comes back to a whole screen', () => {
    const swipe = () => getByGestureTestId('ride-grid-swipe') as unknown as { handlers: { onEnd: (event: object, ended: boolean) => void } };
    const halfWay = async (at: number) => {
      saveTwo();
      await mount();
      const scrollTo = jest.fn();
      nativePager().scrollTo = scrollTo;
      await scroll('onScroll', at * COLUMN);
      expect(scrollTo).not.toHaveBeenCalled();
      return scrollTo;
    };

    test.each([
      [0.3, 0],
      [0.6, 1],
    ])('when the app goes to the background and is back, from %p', async (at, page) => {
      const scrollTo = await halfWay(at);
      for (const state of ['background', 'active']) {
        scrollTo.mockClear();
        await act(async () => appState.forEach((listener) => listener(state)));
        expect(scrollTo.mock.calls).toEqual([[{ x: page * COLUMN, animated: false }]]);
      }
      expect(label('ride-grid-dots')).toBe(`Ekran ${page + 1} z 2`);
    });

    test('when Android takes the touch with the app in front, and not when the finger is lifted', async () => {
      const scrollTo = await halfWay(0.3);
      await act(async () => swipe().handlers.onEnd({}, true));
      expect(scrollTo).not.toHaveBeenCalled(); // React Native does it
      await act(async () => swipe().handlers.onEnd({}, false));
      expect(scrollTo.mock.calls).toEqual([[{ x: 0, animated: false }]]);
    });
  });

  test('the open brightness belt holds the screen; a screen reader is not offered what would not work', async () => {
    saveTwo();
    await mount();
    expect(pager().props.scrollEnabled).toBe(true);
    const touch = { nativeEvent: { pageX: 40, pageY: 700, locationY: 32 } };
    await act(async () => void find('ride-brightness-button').props.onResponderGrant(touch));
    await pass(OPEN_HOLD_MS);
    expect(all('ride-brightness-belt')).toHaveLength(1);
    expect(pager().props.scrollEnabled).toBe(false);
    expect(find('ride-grid-dots').props).toMatchObject({ accessibilityActions: [], accessibilityState: { disabled: true } });
    expect(find('ride-grid-dots').props.accessibilityHint).toBeUndefined();
    await step('next');
    expect(label('ride-grid-dots')).toBe('Ekran 1 z 2');
    await act(async () => void find('ride-brightness-button').props.onResponderRelease(touch));
    await pass(5000);
    expect(pager().props.scrollEnabled).toBe(true);
    expect(find('ride-grid-dots').props.accessibilityActions).toHaveLength(2);
  });
});

describe('around the grid', () => {
  type Node = { type: string; props: { style?: never }; children: Node[] };
  const styleOf = (node: Node) => StyleSheet.flatten(node.props.style) as object | undefined;
  /** Everything that decides where the buttons stand: what is around them and what is above them. */
  function frame() {
    const screen = tree.toJSON() as unknown as Node;
    const safe = screen.children[0]!;
    const box = safe.children[0]!;
    const [scroll, ...below] = box.children;
    return {
      around: [styleOf(screen), styleOf(safe), safe.children.length, styleOf(box)],
      scroll: [scroll!.type, styleOf(scroll!)],
      below: below.map((node) => [node.type, styleOf(node)]),
    };
  }

  test.each([1, 2])('the frame of the buttons is that of the fixed fields in every state, text x%i (#828)', async (fontScale) => {
    mockWindow = { ...mockWindow, fontScale };
    await mount({ rideId: null });
    expect(hasOldFields()).toBe(true);
    const fixed = frame();
    expect(fixed.scroll).toEqual(['RCTScrollView', { flex: 1 }]);
    expect(fixed.below).toHaveLength(1);
    unmount();

    save(
      [{ data: 'speed', size: 'large' }, ...small('distance', 'time'), { data: 'avgSpeed', size: 'wide' }],
      small('avgSpeed', 'elevation'),
      [{ data: 'speed', size: 'large' }, { data: 'time', size: 'large' }, ...small('clock', 'battery')],
    );
    await mount();
    expect(hasGrid()).toBe(true);
    expect(frame()).toEqual(fixed);
    for (const page of [1, 2]) {
      await swipeTo(page);
      expect(label('ride-grid-dots')).toBe(`Ekran ${page + 1} z 3`);
      expect(frame()).toEqual(fixed);
    }
    await swipeTo(1);
    for (const props of [
      { unrecordedKm: 0.7 }, { gpsRecoveryVisible: true }, { gpsRecoveryVisible: true, unrecordedKm: 0.7 }, { gpsSignal: false },
    ]) {
      await update(props);
      expect(frame()).toEqual(fixed);
    }
    for (const props of [{ isPaused: true }, { isStopping: true }]) {
      await update(props);
      expect(hasGrid()).toBe(true);
      expect(frame()).toEqual(fixed);
    }
    await update({});
    await act(async () => pager().props.onScroll({}));
    expect(hasOldFields()).toBe(true);
    expect(frame()).toEqual(fixed);
  });

  test('what waits to be sent and its button stay, whatever the layout', async () => {
    save(small('clock'));
    const onGpsRecoveryPress = jest.fn();
    await mount();
    await update({ gpsRecoveryVisible: true, onGpsRecoveryPress });
    expect(VoiceCueService.speak).toHaveBeenCalledTimes(1);
    expect(find('ride-status')).toBeDefined();
    expect(find('ride-grid').findAllByType(UnsentNotice)).toHaveLength(0);
    act(() => tree.root.findByType(UnsentNotice).props.onPress());
    expect(onGpsRecoveryPress).toHaveBeenCalledTimes(1);
  });

  test('a problem with the location of the phone stands after the fields, in the grid and in the fixed ones (#911)', async () => {
    await mount({ isPaused: true });
    expect(all('ride-location-services-open')).toHaveLength(0);
    await update({ isPaused: true, locationProblem: 'services' });
    expect(hasGrid()).toBe(true);
    expect(find('ride-location-services-open')).toBeDefined();
    expect(find('ride-grid').findAllByProps({ testID: 'ride-location-services-open' })).toHaveLength(0);
    expect(tree.root.findByType(RideGrid).props).toMatchObject({ compact: true, numbers: 1 });
    await act(async () => pager().props.onScroll({}));
    expect(hasOldFields()).toBe(true);
    expect(find('ride-location-services-open')).toBeDefined();
    expect(tree.root.findByType(RideNumbers).props).toMatchObject({ compact: true, numbers: 1 });
  });

  test('START, pause, resume, a failed STOP and STOP', async () => {
    await mount({ isRecording: false, rideId: null });
    expect(find('ride-none')).toBeDefined();
    await update({});
    expect(hasGrid()).toBe(true);
    await press('ride-pause-button');
    expect(onPause).toHaveBeenCalledTimes(1);
    await update({ isPaused: true });
    expect(label('ride-speed')).toBe('Prędkość: Brak pomiaru. Pauza. Pomiar wstrzymany.');
    expect(VoiceCueService.speak).toHaveBeenCalledTimes(1);
    await press('ride-paused-resume');
    expect(onResume).toHaveBeenCalledTimes(1);
    await update({});
    await holdEnd('ride-stop-button');
    expect(onStop).toHaveBeenCalledTimes(1);
    await update({ isStopping: true });
    expect(hasGrid()).toBe(true);
    expect(find('ride-ending')).toBeDefined();
    await update({ failedAction: 'stop' });
    expect(find('ride-stop-failed')).toBeDefined();
    expect(label('ride-speed')).toBe('Prędkość: 31,4 km/h');
    await holdEnd('ride-stop-button');
    expect(onStop).toHaveBeenCalledTimes(2);
    await update({ isRecording: false, rideId: null });
    expect(find('ride-none')).toBeDefined();
  });
});

describe('the reason of a missing average (decision of 24.12.2026)', () => {
  const REASON = 'nieznana, bo telefon nie zapisał części jazdy';
  /** What a screen reader can reach: labels, and texts that nothing hides or replaces. */
  const heard = () => {
    type Node = { props: Record<string, unknown>; children: (Node | string)[] | null } | string;
    const read = (node: Node): string[] => {
      if (typeof node === 'string') return [node];
      if (node.props.importantForAccessibility === 'no-hide-descendants') return [];
      if (node.props.accessible === true && node.props.accessibilityLabel) return [node.props.accessibilityLabel as string];
      return (node.children ?? []).flatMap(read);
    };
    return read(tree.toJSON() as unknown as Node).filter((text) => text.includes(REASON) || text.includes('przerwa w zapisie'));
  };
  const drawn = () => JSON.stringify(tree.toJSON());

  test('it fits: in the field, as in the fixed fields, and nothing under the grid', async () => {
    save(small('avgSpeed', 'speed'), small('clock'));
    await mount({ unrecordedKm: 0.7 });
    expect(find('ride-metric-average-cause').props.children).toBe('przerwa w zapisie');
    expect(all('ride-no-average')).toHaveLength(0);
    expect(heard()).toEqual([`Śr. prędkość: ${REASON}`]);
  });

  test('it does not fit: a dash in the field and a sentence under the grid, only on the screen with that field', async () => {
    mockWindow = { ...mockWindow, fontScale: 2 };
    save(small('avgSpeed', 'speed'), small('clock'));
    await mount({ unrecordedKm: 0.7 });
    expect(drawn()).not.toContain('przerwa w zapisie');
    expect(all('ride-no-average')[0]!.props.children).toBe(`Śr. prędkość: ${REASON}`);
    expect(heard()).toEqual([`Śr. prędkość: ${REASON}`]);
    await swipeTo(1);
    expect(all('ride-no-average')).toHaveLength(0);
    expect(heard()).toEqual([]);
    await swipeTo(0);
    await update({});
    expect(all('ride-no-average')).toHaveLength(0);
  });

  test('a layout without an average says nothing about it', async () => {
    mockWindow = { ...mockWindow, fontScale: 2 };
    save(small('speed'));
    await mount({ unrecordedKm: 0.7 });
    expect([all('ride-no-average').length, heard()]).toEqual([0, []]);
  });
});

describe('a failure gives the fixed fields back until the end of the ride', () => {
  const NONE = {}; // an event without its data
  const paths: Record<string, () => Promise<void>> = {
    'the touch that moves the screens': async () => act(async () => pager().props.onScroll(NONE)),
    'the animation after it': async () => act(async () => pager().props.onMomentumScrollEnd(NONE)),
    'the action of a screen reader': async () => act(async () => find('ride-grid-dots').props.onAccessibilityAction(NONE)),
    'the pager while it is laid out': async () => {
      nativePager().scrollTo = () => {
        throw new Error('layout');
      };
      await act(async () => pager().props.onContentSizeChange(5, 5));
    },
    'the timer of the ride time': async () => {
      const real = performance.now.bind(performance);
      jest.spyOn(performance, 'now').mockImplementationOnce(() => {
        throw new Error('timer');
      }).mockImplementation(real);
      await pass(1000);
    },
    'the timer of the hour': async () => {
      // The first one is the bar above the grid.
      jest.spyOn(Date.prototype, 'getHours').mockReturnValueOnce(10).mockImplementationOnce(() => {
        throw new Error('timer');
      });
      await pass(2000);
    },
    'a change of the battery level': async () => {
      // The first listener is the bar above the grid.
      expect(mockBatteryListeners).toHaveLength(2);
      await act(async () => mockBatteryListeners[1]!(undefined));
    },
    'the timer of the battery': async () => {
      // The first one is the bar above the grid.
      const reads = jest.fn(async () => 0.5).mockResolvedValueOnce(0.5).mockImplementationOnce(() => {
        throw new Error('timer');
      });
      mockBattery = reads;
      await pass(30_000);
    },
  };

  async function expectOldFieldsUntilTheEnd() {
    expect(hasGrid()).toBe(false);
    expect(hasOldFields()).toBe(true);
    expect(label('ride-speed')).toBe('Prędkość: 31,4 km/h');
    await press('ride-pause-button');
    expect(onPause).toHaveBeenCalledTimes(1);
    await update({ isPaused: true });
    await update({});
    expect(hasOldFields()).toBe(true);
    // Another tab took the card away and it came back.
    unmount();
    await mount();
    expect(hasOldFields()).toBe(true);
    await holdEnd('ride-stop-button');
    expect(onStop).toHaveBeenCalledTimes(1);
    await update({ rideId: `${RIDING.rideId}-next` });
    expect(hasGrid()).toBe(true);
  }

  test.each(Object.keys(paths))('%s', async (path) => {
    save(small('speed', 'time', 'clock', 'battery'), small('distance'));
    await mount();
    expect(hasGrid()).toBe(true);
    await paths[path]!();
    await expectOldFieldsUntilTheEnd();
  });

  test('drawing', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const working = mockStorage;
    mockStorage = () => {
      throw new Error('draw');
    };
    await mount();
    mockStorage = working;
    await expectOldFieldsUntilTheEnd();
  });

  test('an effect', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    save(small('time'));
    const add = jest.mocked(AppState.addEventListener);
    const working = add.getMockImplementation()!;
    let broken = true;
    // The listener of the ride time in the grid, not those of the belt and the bar.
    add.mockImplementation((type, listener) => {
      if (broken && new Error().stack!.includes('useRideSeconds')) {
        broken = false;
        throw new Error('effect');
      }
      return working(type, listener);
    });
    await mount();
    expect(broken).toBe(false);
    await expectOldFieldsUntilTheEnd();
  });

  test('the return from the background', async () => {
    save(small('speed', 'time'));
    await mount();
    const real = performance.now.bind(performance);
    jest.spyOn(performance, 'now').mockImplementationOnce(() => {
      throw new Error('listener');
    }).mockImplementation(real);
    await act(async () => appState.forEach((listener) => listener('active')));
    await expectOldFieldsUntilTheEnd();
  });
});

describe('look', () => {
  test('the numbers are never made smaller or cut by the phone itself, only counted', async () => {
    mockWindow = { ...mockWindow, fontScale: 2 };
    save(small('time', 'distance', 'avgSpeed', 'elevation'));
    await mount();
    const texts = (testID: string) => find(testID).findAllByType(Text).map((n) => n.props);
    const [name, value, unit] = texts('ride-metric-distance');
    expect(name).toMatchObject({ children: 'Dystans', numberOfLines: 1, allowFontScaling: false });
    for (const text of [value, unit]) {
      expect(text).toMatchObject({ allowFontScaling: false });
      expect(text!.adjustsFontSizeToFit ?? text!.numberOfLines).toBeUndefined();
    }
    expect(StyleSheet.flatten(value!.style).fontSize).toBeGreaterThan(50);
    // The room to spare that rideGridSizes.test.ts counts on.
    expect(StyleSheet.flatten(all('ride-metric-distance')[0]!.props.style).paddingHorizontal).toBe(DRAWN_PADDING);
    expect(StyleSheet.flatten(texts('ride-metric-time')[1]!.style).fontSize).toBeGreaterThanOrEqual(33);
    expect(texts('ride-metric-time')[0]!.children).toBe('Czas');
    expect(texts('ride-metric-elevation')[0]!.children).toBe('Przewyższ.');
    expect(label('ride-metric-elevation')).toBe('Przewyższenie: 184 m');
  });

  test('night', async () => {
    saveTwo();
    await mount({ night: true });
    expect(StyleSheet.flatten(all('ride-speed')[0]!.props.style)).toMatchObject({
      backgroundColor: ALPINE_NIGHT_RIDE.speedFace,
    });
    expect(StyleSheet.flatten(find('ride-speed').findAllByType(Text)[0]!.props.style).color).toBe(ALPINE_NIGHT_RIDE.ink);
    const dots = all('ride-grid-dots')[0]!.children as TestRenderer.ReactTestInstance[];
    expect(dots.map((dot) => StyleSheet.flatten(dot.props.style).borderColor)).toEqual([ALPINE_NIGHT_RIDE.ink, ALPINE_NIGHT_RIDE.ink]);
  });
});
