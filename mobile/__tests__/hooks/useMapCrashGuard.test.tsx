/** When the screen may mount the map (#719, P6a): the hook over the real guard. */
import React from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

const mockKept = new Map<string, string>();
let mockDrops = false;
jest.mock('../../src/bootstrap/storage', () => ({
  getAppStorage: () => ({
    getString: (key: string) => mockKept.get(key),
    set: (key: string, value: string) => void (mockDrops || mockKept.set(key, value)),
  }),
}));

import { useMapCrashGuard } from '../../src/hooks/useMapCrashGuard';
import { RELEASE_AFTER_MS } from '../../src/map/mapCrashGuard';

const stored = () => JSON.parse(mockKept.get('map_crash_guard_v1')!) as { running: boolean; failures: number };
/** The guard listens once for the whole life of the app, so its listener outlives a test. */
const listeners = new Set<(state: AppStateStatus) => void>();
const goTo = (state: AppStateStatus) =>
  act(() => {
    (AppState as { currentState: string }).currentState = state;
    [...listeners].forEach((listener) => listener(state));
  });
const got = {} as { guard: ReturnType<typeof useMapCrashGuard> };
let tree: TestRenderer.ReactTestRenderer;
/** The marker as it was in the memory when the map was mounted. */
let atMount: boolean[] = [];

function Map_() {
  React.useLayoutEffect(() => void atMount.push(stored().running), []);
  return null;
}
function Screen({ rideId, wanted }: { rideId: string | null; wanted: boolean }) {
  const guard = useMapCrashGuard(rideId, wanted);
  Object.assign(got, { guard });
  return guard.mayMount ? <Map_ /> : null;
}
const show = (rideId: string | null, wanted = true) =>
  act(() => void (tree ? tree.update(<Screen rideId={rideId} wanted={wanted} />) : (tree = TestRenderer.create(<Screen rideId={rideId} wanted={wanted} />))));
const mounted = () => tree.root.findAllByType(Map_).length === 1;
const passed = () => act(() => void jest.advanceTimersByTime(RELEASE_AFTER_MS));

beforeEach(() => {
  mockKept.clear();
  mockDrops = false;
  atMount = [];
  tree = undefined as never;
  jest.useFakeTimers();
  (AppState as { currentState: string }).currentState = 'active';
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    listeners.add(listener);
    return { remove: () => listeners.delete(listener) } as never;
  });
});
afterEach(() => {
  act(() => tree.unmount());
  passed();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('M1: the map mounts only after the marker is stored', () => {
  show('7');
  expect(mounted()).toBe(true);
  expect(atMount).toEqual([true]);
});

test('M1: a marker that does not stay in the memory: no map', () => {
  mockDrops = true;
  show('7');
  expect(mounted()).toBe(false);
});

test('without the number of the ride, or unwanted, nothing is stored and nothing mounts', () => {
  show(null);
  expect(mounted()).toBe(false);
  show('7', false);
  expect(mounted()).toBe(false);
  expect(mockKept.size).toBe(0);
});

test('M2: leaving the screen unmounts at once and takes the marker away a while later', () => {
  show('7');
  show('7', false);
  expect(mounted()).toBe(false);
  expect(stored().running).toBe(true);
  passed();
  expect(stored().running).toBe(false);
});

test('M2: the same when the whole screen goes', () => {
  show('7');
  act(() => tree.unmount());
  passed();
  expect(stored().running).toBe(false);
});

test.each(['background', 'inactive'] as const)('M2: in %s the map goes, then its marker; in front it returns', (state) => {
  show('7');
  goTo(state);
  expect(mounted()).toBe(false);
  expect(stored().running).toBe(true);
  passed();
  expect(stored().running).toBe(false);
  goTo('active');
  expect(mounted()).toBe(true);
  expect(atMount).toEqual([true, true]);
});

test('M2: back in front with no map wanted any more, the old native view is marked for 5 s', () => {
  show('7');
  goTo('background');
  passed();
  show('7', false);
  expect(stored().running).toBe(false);
  goTo('active');
  expect(mounted()).toBe(false);
  expect(stored().running).toBe(true);
  passed();
  expect(stored().running).toBe(false);
});

test('another ride gets its own marker before its map', () => {
  show('7');
  show('8');
  expect(mounted()).toBe(true);
  expect(JSON.parse(mockKept.get('map_crash_guard_v1')!)).toMatchObject({ rideId: '8', running: true });
});

test('M3: an error takes the map away; it returns only by hand, on a pause; after the second not at all', () => {
  show('7');
  act(() => got.guard.fail());
  expect(mounted()).toBe(false);
  expect(got.guard.state).toBe('manual');
  passed();
  expect(stored()).toMatchObject({ running: false, failures: 1 });
  act(() => got.guard.allowAgain(false));
  expect(mounted()).toBe(false);
  act(() => got.guard.allowAgain(true));
  expect(mounted()).toBe(true);
  act(() => got.guard.fail());
  expect(got.guard.state).toBe('off-for-ride');
  act(() => got.guard.allowAgain(true));
  expect(mounted()).toBe(false);
});

test('M3: with no ride the rider may turn it on for the next one', () => {
  show('7');
  act(() => got.guard.fail());
  show(null);
  act(() => got.guard.allowAgain(null));
  show('8');
  expect(mounted()).toBe(true);
});
