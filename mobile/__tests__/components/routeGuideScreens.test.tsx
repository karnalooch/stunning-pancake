/** Following a route on the screens (#933, A0-2), with the feature switched on. All places are made up. */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { AccessibilityInfo, AppState, Text, type AppStateStatus } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('../../src/ride/routeGuideSwitch', () => ({ ROUTE_GUIDE_ENABLED: true }));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({}), useIsFocused: () => true }));
jest.mock('@maplibre/maplibre-react-native', () => {
  const part = ({ children }: { children?: React.ReactNode }) => children ?? null;
  return { Map: part, Camera: () => null, GeoJSONSource: part, Layer: () => null };
});
let mockPosition: { coords: { latitude: number; longitude: number; accuracy: number | null } } | null = null;
let mockLocationThrows = false;
jest.mock('expo-location', () => ({
  getLastKnownPositionAsync: jest.fn(async () => {
    if (mockLocationThrows) throw new Error('location off');
    return mockPosition;
  }),
}));
jest.mock('../../src/services/HapticService', () => ({ HapticService: { trigger: jest.fn() } }));
jest.mock('../../src/services/VoiceCueService', () => ({ VoiceCueService: { speak: jest.fn(async () => undefined) } }));
let mockOpenRide: string | null = null;
jest.mock('../../src/services/GpsSyncManager', () => ({ getOpenRideState: () => mockOpenRide }));
let mockRoute: { name: string | null; segments: { lat: number; lon: number }[][] } | null = null;
jest.mock('../../src/services/guideRouteStore', () => ({
  loadGuideRoute: jest.fn(async () => mockRoute),
  clearGuideRoute: jest.fn(async () => {
    mockRoute = null;
  }),
}));
let mockPick: () => Promise<string> = async () => 'cancelled';
jest.mock('../../src/services/guideRoutePick', () => ({ pickGuideRoute: () => mockPick() }));

import { Layer } from '@maplibre/maplibre-react-native';
import * as Location from 'expo-location';
import { RideMapView } from '../../src/components/RideMapView';
import { RouteGuideBar } from '../../src/components/ride/alpine/RouteGuideBar';
import { useI18n } from '../../src/i18n/useI18n';
import { setMapsOn } from '../../src/map/mapsSwitch';
import { forgetGuide, guideProgress, keepGuideProgress } from '../../src/ride/guideProgress';
import { prepareRoute } from '../../src/ride/routeGuide';
import { RouteFileCard } from '../../src/screens/alpine/RouteFileCard';
import { HapticService } from '../../src/services/HapticService';
import { VoiceCueService } from '../../src/services/VoiceCueService';

/** A straight line to the north, about 3.3 km. */
const LINE = [
  { lat: 0, lon: 0 },
  { lat: 0.03, lon: 0 },
];
const route = prepareRoute({ name: null, segments: [LINE] });
/** Metres east of the line, a little further along it with every step. */
let step = 0;
const at = (eastM: number, accuracy: number | null = 8) => {
  step += 1;
  mockPosition = { coords: { latitude: 0.001 + step * 0.0001, longitude: eastM / 111_320, accuracy } };
};

let tree: TestRenderer.ReactTestRenderer;
let listeners: ((state: AppStateStatus) => void)[] = [];
const appState = async (state: AppStateStatus) => {
  AppState.currentState = state;
  await act(async () => listeners.slice().forEach((listener) => listener(state)));
};
const reading = async (eastM: number, accuracy?: number | null) => {
  at(eastM, accuracy);
  await act(async () => void jest.advanceTimersByTime(2000));
};
/** A ride of its own for every test: what was told in one is remembered. */
let ride = 0;
const bar = (running = true) => <RouteGuideBar ride={`1/${ride}`} route={route} running={running} night={false} />;
const mount = async (element: React.ReactElement) => {
  await act(async () => {
    tree = TestRenderer.create(element);
  });
};
const has = (testID: string) => tree.root.findAllByProps({ testID }).length > 0;
const screen = () => tree.root.findAllByType(Text).map((t) => [t.props.children].flat().join('')).join('|');
const felt = () => jest.mocked(HapticService.trigger).mock.calls.map(([pattern]) => pattern);

beforeEach(() => {
  jest.useFakeTimers();
  step = 0;
  ride += 1;
  mockPosition = null;
  mockLocationThrows = false;
  mockOpenRide = null;
  mockRoute = null;
  listeners = [];
  AppState.currentState = 'active';
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    listeners.push(listener as (state: AppStateStatus) => void);
    return { remove: () => void (listeners = listeners.filter((l) => l !== listener)) } as never;
  });
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
  jest.mocked(HapticService.trigger).mockReset();
  jest.mocked(VoiceCueService.speak).mockClear();
  act(() => useI18n.getState().setLocale('pl'));
});
afterEach(() => {
  act(() => tree.unmount());
  jest.useRealTimers();
});

describe('the bar of the ride screen', () => {
  test('off the route after three positions, one signal; one more on the way back', async () => {
    at(0);
    await mount(bar());
    await reading(0);
    expect(screen()).toContain('Do końca trasy:');
    for (let i = 0; i < 2; i += 1) await reading(100);
    expect(felt()).toEqual([]);
    for (let i = 0; i < 3; i += 1) await reading(100);
    expect(felt()).toEqual(['route_left']);
    expect(screen()).toContain('Jesteś poza trasą (ok. 100 m)');
    expect(VoiceCueService.speak).toHaveBeenCalledWith('Jesteś poza trasą (ok. 100 m)');
    await reading(5);
    expect(felt()).toEqual(['route_left', 'route_back']);
    expect(screen()).toContain('Znów na trasie');
    await act(async () => void jest.advanceTimersByTime(15_000));
    expect(screen()).not.toContain('Znów na trasie');
  });

  test('a position with unknown or poor accuracy, or within it, tells nothing', async () => {
    at(0);
    await mount(bar());
    for (const accuracy of [null, 0, 60]) await reading(200, accuracy);
    for (let i = 0; i < 4; i += 1) await reading(80, 40);
    expect(felt()).toEqual([]);
  });

  test('silent on pause and away from the app; counting starts again from the first change', async () => {
    at(0);
    await mount(bar());
    for (let i = 0; i < 2; i += 1) await reading(100);
    await act(async () => tree.update(bar(false)));
    for (let i = 0; i < 4; i += 1) await reading(100);
    await act(async () => tree.update(bar()));
    for (const state of ['inactive', 'background'] as const) {
      await appState(state);
      for (let i = 0; i < 4; i += 1) await reading(100);
      expect(felt()).toEqual([]);
    }
    await appState('active');
    for (let i = 0; i < 2; i += 1) await reading(100);
    expect(felt()).toEqual([]);
    // The read at the return was the old one: three changed positions after it.
    await reading(100);
    expect(felt()).toEqual(['route_left']);
  });

  test('a failure takes the bar away and reaches nothing else; location off is no failure', async () => {
    mockLocationThrows = true;
    await mount(
      <>
        {bar()}
        <Text>STOP</Text>
      </>,
    );
    await reading(0);
    expect(has('route-guide')).toBe(true);
    mockLocationThrows = false;
    jest.mocked(HapticService.trigger).mockImplementation(() => {
      throw new Error('made up');
    });
    for (let i = 0; i < 5; i += 1) await reading(100);
    expect(has('route-guide')).toBe(false);
    expect(screen()).toContain('STOP');
    const reads = jest.mocked(Location.getLastKnownPositionAsync).mock.calls.length;
    await reading(100);
    expect(Location.getLastKnownPositionAsync).toHaveBeenCalledTimes(reads);
  });
});

test('told behind a dark screen: seen at once in front, and not told again', async () => {
  at(100);
  await mount(bar());
  await appState('background');
  keepGuideProgress(`1/${ride}`, { ...guideProgress(`1/${ride}`), off: true, distanceM: 120 });
  await appState('active');
  expect(screen()).toContain('Jesteś poza trasą (ok. 120 m)');
  for (let i = 0; i < 5; i += 1) await reading(100);
  expect(felt()).toEqual([]);
  await reading(5);
  expect(felt()).toEqual(['route_back']);
});

test('a position that comes after the bar is gone is not kept', async () => {
  let answer!: (position: Location.LocationObject) => void;
  jest.mocked(Location.getLastKnownPositionAsync).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
  await mount(bar());
  await act(async () => tree.update(<Text>sign in</Text>));
  forgetGuide();
  at(100);
  await act(async () => answer(mockPosition as Location.LocationObject));
  expect(guideProgress(`1/${ride}`).last).toBeNull();
});

test('the route lies under the line ridden, on a source of its own; a single point is no line', async () => {
  act(() => setMapsOn(true));
  const guide: [number, number][][] = [[[21, 52], [21, 52.1]], [[22, 52]]];
  await mount(<RideMapView guideSegments={[]} routeSegments={[[[21, 52], [21.1, 52]]]} />);
  await act(async () => tree.update(<RideMapView guideSegments={guide} routeSegments={[[[21, 52], [21.1, 52]]]} />));
  expect(tree.root.findByProps({ id: 'guide-route' }).props.data.features).toHaveLength(1);
  expect(tree.root.findAllByType(Layer).map((l) => l.props.id)).toEqual([
    'guide-route-line',
    'ride-route-casing',
    'ride-route-line',
  ]);
});

describe('the route on Start', () => {
  const press = async (testID: string) => {
    await act(async () => tree.root.findAllByProps({ testID })[0]!.props.onPress());
  };

  test('load, see the name, remove', async () => {
    await mount(<RouteFileCard />);
    expect(has('start-route-remove')).toBe(false);
    mockPick = async () => {
      mockRoute = { name: 'Pętla testowa', segments: [LINE] };
      return 'saved';
    };
    await press('start-route-load');
    expect(screen()).toContain('Trasa: Pętla testowa');
    mockPick = async () => 'noTrack';
    await press('start-route-load');
    expect(screen()).toContain('W pliku nie ma śladu ani trasy.');
    expect(screen()).toContain('Trasa: Pętla testowa');
    await press('start-route-remove');
    expect(screen()).not.toContain('Pętla testowa');
    mockPick = async () => 'cancelled';
    await press('start-route-load');
    expect(has('start-route-refusal')).toBe(false);
  });

  test.each(['active', 'paused', 'unknown'])('nothing of it while a ride is %s', async (state) => {
    mockOpenRide = state;
    await mount(<RouteFileCard />);
    expect(has('start-route')).toBe(false);
  });
});

test('the guidance reaches nothing of the recording (#933)', () => {
  for (const file of ['hooks/useRouteGuide.ts', 'hooks/useGuideRoute.ts', 'components/ride/alpine/RouteGuideBar.tsx']) {
    const source = fs.readFileSync(path.join(__dirname, '../../src', file), 'utf8');
    expect(source).not.toMatch(/GpsSyncManager|gpsStorage|startLocationUpdates/);
  }
});
