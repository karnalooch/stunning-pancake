/** The map as a field of the ride screen (#719, P6b), with both constants switched on. All places are made up. */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { AccessibilityInfo, AppState, Platform } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 360, height: 800, scale: 3, fontScale: 1 }),
}));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireActual('react-native').View }));
jest.mock('../../src/ride/rideViews', () => ({ RIDE_GRID_ENABLED: true, RIDE_MAP_ENABLED: true }));
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate }), useIsFocused: () => true }));

let mockStored: Map<string, string>;
let mockDropWrites = false;
jest.mock('../../src/bootstrap/storage', () => ({
  getAppStorage: () => ({
    getString: (key: string) => mockStored.get(key),
    set: (key: string, value: string) => void (mockDropWrites && key === 'map_crash_guard_v1' ? 0 : mockStored.set(key, value)),
    delete: (key: string) => mockStored.delete(key),
    contains: (key: string) => mockStored.has(key),
  }),
}));
jest.mock('../../src/services/monotonicClock', () => ({ monotonicNowMs: () => Date.now() }));

const mockKeep = jest.fn(async () => undefined);
const mockRelease = jest.fn(async () => undefined);
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: () => mockKeep(),
  deactivateKeepAwake: () => mockRelease(),
}));

/** Where the map is made to throw. */
let mockThrows: 'render' | 'effect' | null = null;
/** The stored marker at every mount of MapLibre. */
let mockMarkers: (string | undefined)[] = [];
jest.mock('@maplibre/maplibre-react-native', () => {
  const { forwardRef, useEffect, useImperativeHandle, useState } = jest.requireActual('react');
  const Map = ({ children }: { children?: React.ReactNode }) => {
    useState(() => mockMarkers.push(mockStored.get('map_crash_guard_v1')));
    useEffect(() => undefined, []);
    if (mockThrows === 'render') throw new Error('made up');
    return children ?? null;
  };
  const Camera = forwardRef((_: object, ref: unknown) => {
    useImperativeHandle(ref, () => ({
      easeTo: () => {
        if (mockThrows === 'effect') throw new Error('made up');
      },
    }));
    return null;
  });
  return { Map, Camera, GeoJSONSource: ({ children }: { children?: React.ReactNode }) => children, Layer: () => null };
});
let mockNetwork: ((state: unknown) => void)[] = [];
jest.mock('@react-native-community/netinfo', () => ({
  addEventListener: (listener: (state: unknown) => void) => {
    mockNetwork.push(listener);
    return () => void (mockNetwork = mockNetwork.filter((one) => one !== listener));
  },
}));
jest.mock('expo-battery', () => ({
  getBatteryLevelAsync: async () => 0.8,
  addBatteryLevelListener: () => ({ remove: () => undefined }),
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

import { Map as LibreMap } from '@maplibre/maplibre-react-native';
import { useI18n } from '../../src/i18n/useI18n';
import { MAP_GUARD_KEY } from '../../src/map/mapCrashGuard';
import { MAP_STYLE_4VELO, MAP_STYLE_4VELO_NIGHT } from '../../src/map/mapStyle';
import { setMapsOn, useMapsSwitch } from '../../src/map/mapsSwitch';
import { showRecordedLine } from '../../src/ride/recordedLine';
import type { TrailPoint } from '../../src/ride/rideTrail';
import { RideAlpine } from '../../src/screens/alpine/RideAlpine';

type Props = React.ComponentProps<typeof RideAlpine>;
const onPause = jest.fn();
const onStop = jest.fn();
let ride = 0;
let props: Props;
let tree: TestRenderer.ReactTestRenderer;
/** About `m` metres north of the start of the made-up ride. */
const at = (m: number): TrailPoint => [21, 52 + m / 111_320];

const mount = async (change: Partial<Props> = {}) => {
  props = { ...props, ...change };
  await act(async () => void (tree = TestRenderer.create(<RideAlpine {...props} />)));
};
const update = async (change: Partial<Props>) => {
  props = { ...props, ...change };
  await act(async () => tree.update(<RideAlpine {...props} />));
};
const pass = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
/** As on the ride: a new reading every 2 s. */
const go = async (...metres: number[]) => {
  for (const m of metres) {
    await pass(2_000);
    await update({ liveCoord: at(m), liveDistanceKm: props.liveDistanceKm! + 0.005 });
  }
};
const find = (testID: string) => tree.root.findAllByProps({ testID })[0]!;
const has = (testID: string) => tree.root.findAllByProps({ testID }).length > 0;
const press = (testID: string) => act(async () => void find(testID).props.onPress());
const maps = () => tree.root.findAllByType(LibreMap as never);
const texts = () => tree.root.findAllByType('Text' as never).map((n) => [n.props.children].flat().join('')).join('|');
const swipeTo = (page: number) =>
  act(async () => void find('ride-grid-pager').props.onScroll({ nativeEvent: { contentOffset: { x: page * 360, y: 0 } } }));
const line = () =>
  (tree.root.findAllByProps({ id: 'ride-route' })[0]?.props.data as GeoJSON.FeatureCollection<GeoJSON.LineString>)?.features.map(
    (feature) => feature.geometry.coordinates,
  );
const network = (isConnected: boolean) =>
  act(async () => mockNetwork.forEach((listener) => listener({ isConnected, isInternetReachable: isConnected })));
/** What a process that died with the map leaves behind. */
const died = (rideId: string, failures = 0) =>
  mockStored.set(MAP_GUARD_KEY, JSON.stringify({ rideId, failures, held: false, running: true }));
const guard = () => JSON.parse(mockStored.get(MAP_GUARD_KEY)!) as Record<string, unknown>;

beforeEach(() => {
  jest.useFakeTimers({ now: Date.parse('2026-12-26T10:00:00Z') });
  jest.clearAllMocks();
  jest.replaceProperty(Platform, 'OS', 'android');
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
  jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: () => undefined } as never);
  AppState.currentState = 'active';
  mockStored = new Map();
  mockDropWrites = false;
  mockThrows = null;
  mockMarkers = [];
  mockNetwork = [];
  act(() => {
    useI18n.getState().setLocale('pl');
    setMapsOn(true);
  });
  ride += 1;
  props = {
    isRecording: true, rideId: `ride-${ride}`, accountId: 1, gpsSignal: true, liveSpeed: 5, liveDistanceKm: 0,
    liveElapsedS: 60, liveCoord: at(0), onPause, onStop,
  };
});
afterEach(async () => {
  act(() => tree.unmount());
  await pass(6_000); // the marker of this test goes
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('when MapLibre exists', () => {
  test('only on the open screen with a map, with the marker stored before it', async () => {
    await mount();
    expect(maps()).toHaveLength(0);
    expect(mockStored.has(MAP_GUARD_KEY)).toBe(false);
    await swipeTo(1);
    expect(maps()).toHaveLength(1);
    expect(JSON.parse(mockMarkers[0]!)).toMatchObject({ rideId: props.rideId, running: true });
    await swipeTo(0);
    expect(maps()).toHaveLength(0);
    await pass(5_000);
    expect(guard().running).toBe(false);
  });

  test.each([
    ['behind another tab', { visible: false }],
    ['after STOP was pressed', { isStopping: true }],
  ] as const)('not %s', async (_name, change) => {
    await mount();
    await swipeTo(1);
    await update(change);
    expect(maps()).toHaveLength(0);
  });

  test('not before a position of this ride', async () => {
    await mount({ liveCoord: null });
    await swipeTo(1);
    expect(texts()).toContain('Czekam na GPS');
    expect(maps()).toHaveLength(0);
    await go(0);
    expect(maps()).toHaveLength(1);
  });

  test('not with a marker that cannot be stored', async () => {
    mockDropWrites = true;
    await mount();
    await swipeTo(1);
    expect(maps()).toHaveLength(0);
    expect(find('ride-grid')).toBeDefined();
  });

  test('not with the maps off, which the field turns on', async () => {
    act(() => setMapsOn(false));
    await mount();
    await swipeTo(1);
    expect(texts()).toContain('Mapy są wyłączone');
    expect(maps()).toHaveLength(0);
    expect(mockStored.has(MAP_GUARD_KEY)).toBe(false);
    await press('maps-turn-on');
    expect(maps()).toHaveLength(1);
  });
});

describe('the line and the notes', () => {
  test('goes on while the numbers are shown, and takes no touch', async () => {
    await mount();
    await go(10, 20);
    await swipeTo(1);
    expect(line()).toEqual([[at(0), at(10), at(20)]]);
    expect(maps()[0]!.props).toMatchObject({ dragPan: false, touchZoom: false, mapStyle: MAP_STYLE_4VELO });
  });

  test('the night style by night', async () => {
    await mount({ night: true });
    await swipeTo(1);
    expect(maps()[0]!.props.mapStyle).toBe(MAP_STYLE_4VELO_NIGHT);
  });

  test('two levels of zoom, remembered for the ride', async () => {
    await mount();
    await swipeTo(1);
    const selected = (level: string) => find(`ride-map-${level}`).props.accessibilityState.selected;
    expect([selected('near'), selected('far')]).toEqual([true, false]);
    await press('ride-map-far');
    await swipeTo(0);
    await swipeTo(1);
    expect(selected('far')).toBe(true);
  });

  test('offline says that only the line is shown, and is no failure', async () => {
    await mount();
    await swipeTo(1);
    await network(false);
    expect(texts()).toContain('Brak sieci. Widać sam ślad.');
    expect(maps()).toHaveLength(1);
    await network(true);
    expect(has('ride-map-note')).toBe(false);
  });

  test('a style that cannot be loaded is told as offline', async () => {
    await mount();
    await swipeTo(1);
    await act(async () => maps()[0]!.props.onDidFailLoadingMap());
    expect(texts()).toContain('Brak sieci. Widać sam ślad.');
  });

  test('after a new start in the middle of a ride, until touched', async () => {
    await mount({ liveDistanceKm: 3 });
    await swipeTo(1);
    expect(texts()).toContain('Na mapie brakuje początku śladu. Zapis jazdy trwa dalej.');
    await press('ride-map-note');
    expect(has('ride-map-note')).toBe(false);
  });

  test('the line of the recording has no gap after a dark screen, and lacks its beginning only when it does (#964)', async () => {
    const line150 = [Array.from({ length: 16 }, (_, i) => at(i * 10))];
    const recorded = (segments: TrailPoint[][], gapped = false) =>
      act(async () => showRecordedLine({ ride: `1/${props.rideId}`, segments, gapped }));
    await mount({ liveDistanceKm: 0.15 });
    await swipeTo(1);
    // The screen alone began in the middle; the recording has all of it.
    expect(texts()).toContain('Na mapie brakuje początku śladu.');
    await recorded(line150);
    expect(line()).toEqual(line150);
    expect(has('ride-map-note')).toBe(false);
    await recorded([line150[0]!, [at(900)]], true);
    expect(texts()).toContain('Ślad na mapie ma przerwę. Zapis jazdy trwa dalej.');
    await act(async () => showRecordedLine(null));
  });

  test('a gap is told once, after the first new point', async () => {
    const GAP = 'Ślad na mapie ma przerwę. Zapis jazdy trwa dalej.';
    await mount();
    await swipeTo(1);
    await go(10, 20);
    expect(has('ride-map-note')).toBe(false);
    await pass(60_000);
    await update({ liveCoord: at(20) }); // the old value comes first
    expect(has('ride-map-note')).toBe(false);
    await go(400);
    expect(texts()).toContain(GAP);
    await press('ride-map-note');
    await pass(60_000);
    await go(800, 810);
    expect(has('ride-map-note')).toBe(false);
  });
});

describe('after the app closed with the map', () => {
  const RESUMING = 'Aplikacja się zamknęła. Wznawiamy zapis jazdy.';

  test('recording works only after a new point; the map comes back on a pause, by hand', async () => {
    died(`ride-${ride}`);
    await mount({ liveCoord: null });
    await swipeTo(1);
    expect(texts()).toContain(RESUMING);
    await go(0);
    await update({ liveCoord: at(0) });
    expect(texts()).toContain(RESUMING);
    expect(has('ride-map-again')).toBe(false);
    await go(5);
    expect(texts()).toContain('Zapis znów działa, ale w trasie może być przerwa.|Mapa jest wyłączona. Włączysz ją na pauzie.');
    expect(maps()).toHaveLength(0);
    await update({ isPaused: true, isRecording: false });
    expect(texts()).toContain('Aplikacja się zamknęła. W trasie może być przerwa.|Mapa jest wyłączona.');
    await press('ride-map-again');
    expect(maps()).toHaveLength(1);
  });

  test('on a pause nothing says that recording resumes', async () => {
    died(`ride-${ride}`);
    await mount({ isPaused: true, isRecording: false });
    await swipeTo(1);
    expect(texts()).not.toContain(RESUMING);
    expect(has('ride-map-again')).toBe(true);
  });

  test('a second time in the ride it stays off', async () => {
    died(`ride-${ride}`, 1);
    await mount();
    await swipeTo(1);
    await go(5);
    expect(texts()).toContain('Mapa zostaje wyłączona do końca tej jazdy.');
    await update({ isPaused: true, isRecording: false });
    expect(has('ride-map-again')).toBe(false);
    expect(maps()).toHaveLength(0);
  });

  test('in an earlier ride it says nothing about closing', async () => {
    died('an earlier ride', 1);
    await mount();
    await swipeTo(1);
    expect(texts()).toContain('Mapa jest wyłączona po awarii.|Włączysz ją na pauzie.');
    expect(texts()).not.toContain('Aplikacja się zamknęła');
    await update({ isPaused: true, isRecording: false });
    await press('ride-map-again');
    expect(maps()).toHaveLength(1);
  });
});

describe('an error of the map alone', () => {
  const fails = async (how: () => Promise<unknown>) => {
    await how();
    expect(texts()).toContain('Mapa wyłączyła się po błędzie|Zapis jazdy trwa dalej.|Włączysz ją na pauzie.');
    expect(maps()).toHaveLength(0);
    // The grid and both buttons of the ride stay.
    expect(has('ride-grid')).toBe(true);
    await press('ride-pause-button');
    expect(onPause).toHaveBeenCalled();
    expect(has('ride-stop-button')).toBe(true);
    await update({ isPaused: true, isRecording: false });
    mockThrows = null;
    await press('ride-map-again');
    expect(maps()).toHaveLength(1);
  };

  test.each(['render', 'effect'] as const)('in its %s', async (where) => {
    await mount();
    mockThrows = where;
    await fails(() => swipeTo(1));
  });

  test('in an event', async () => {
    await mount();
    await swipeTo(1);
    await fails(() => act(async () => mockNetwork.forEach((listener) => listener(null))));
  });

  test.each([
    ['the button of the map sources', 'map-sources'],
    ['turning the maps on', 'maps-turn-on'],
  ])('in %s', async (_name, button) => {
    let stop = () => undefined as void;
    if (button === 'maps-turn-on') act(() => setMapsOn(false));
    await mount();
    await swipeTo(1);
    mockNavigate.mockImplementationOnce(() => {
      throw new Error('made up');
    });
    if (button === 'maps-turn-on') {
      stop = useMapsSwitch.subscribe(() => {
        throw new Error('made up');
      });
    }
    await press(button);
    stop();
    expect(texts()).toContain('Mapa wyłączyła się po błędzie');
    expect(maps()).toHaveLength(0);
    expect(has('ride-grid')).toBe(true);
  });

  test('a second one keeps the map off until the end of the ride', async () => {
    await mount();
    await swipeTo(1);
    const failOnce = () => act(async () => mockNetwork.forEach((listener) => listener(null)));
    await failOnce();
    await update({ isPaused: true, isRecording: false });
    await press('ride-map-again');
    await failOnce();
    const OFF = 'Mapa zostaje wyłączona do końca tej jazdy.';
    expect(texts()).toContain(`Mapa wyłączyła się po błędzie|${OFF}`);
    expect(has('ride-map-again')).toBe(false);
    expect(maps()).toHaveLength(0);
    await update({ isPaused: false, isRecording: true });
    expect(texts()).toContain(`Mapa wyłączyła się po błędzie|Zapis jazdy trwa dalej.|${OFF}`);
  });
});

describe('the screen stays on only with the map in sight (P7b)', () => {
  /** Whether the screen is held now: one request more than releases. */
  const held = () => mockKeep.mock.calls.length - mockRelease.mock.calls.length;
  const onMap = async (change: Partial<Props> = {}) => {
    await mount(change);
    await swipeTo(1);
    expect(held()).toBe(1);
  };

  test('not on the numbers, also after the map was shown', async () => {
    await mount();
    expect(held()).toBe(0);
    await swipeTo(1);
    expect(held()).toBe(1);
    await swipeTo(0);
    expect(held()).toBe(0);
  });

  test.each([
    ['on a pause', { isPaused: true, isRecording: false }],
    ['behind another tab', { visible: false }],
    ['after STOP was pressed', { isStopping: true }],
    ['after the ride', { isRecording: false, rideId: null }],
  ] as const)('not %s', async (_name, change) => {
    await onMap();
    await update(change);
    expect(held()).toBe(0);
  });

  test('not after a failure of the map', async () => {
    await onMap();
    mockThrows = 'effect';
    await press('ride-map-far');
    expect(maps()).toHaveLength(0);
    expect(held()).toBe(0);
  });

  test('not with the maps off, nor before a position', async () => {
    act(() => setMapsOn(false));
    await mount({ liveCoord: null });
    await swipeTo(1);
    await press('maps-turn-on');
    expect(texts()).toContain('Czekam na GPS');
    expect(held()).toBe(0);
    await go(0);
    expect(held()).toBe(1);
  });

  test('released when the ride screen goes away', async () => {
    await onMap();
    await act(async () => tree.unmount());
    expect(held()).toBe(0);
  });
});

test('the files of the map import nothing of the recording or of its store', () => {
  const files = [
    'components/ride/grid/RideMapField.tsx',
    'components/ride/grid/RideMapBoundary.tsx',
    'components/RideMapView.tsx',
    'hooks/useRideTrail.ts',
    'hooks/useMapCrashGuard.ts',
    'ride/rideTrail.ts',
    'ride/recordedLine.ts',
    'map/mapCrashGuard.ts',
  ];
  for (const file of files) {
    const code = fs.readFileSync(path.join(__dirname, '../../src', file), 'utf8');
    expect([file, /from '[^']*(GpsSyncManager|gps[A-Z]\w*|useRideLifecycle)'/.test(code)]).toEqual([file, false]);
  }
});
