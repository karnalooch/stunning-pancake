/** The screen does not sleep only while the rider rides and sees the map (#719, P7b). */
import React from 'react';
import { AppState } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

const mockViews = { grid: true, map: true };
jest.mock('../../src/ride/rideViews', () => ({
  get RIDE_GRID_ENABLED() {
    return mockViews.grid;
  },
  get RIDE_MAP_ENABLED() {
    return mockViews.map;
  },
}));
const mockStored = new Map<string, string>();
jest.mock('../../src/bootstrap/storage', () => ({
  getAppStorage: () => ({ getString: (key: string) => mockStored.get(key), set: (key: string, value: string) => void mockStored.set(key, value) }),
}));
const mockKeep = jest.fn();
const mockRelease = jest.fn();
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: (tag: string) => mockKeep(tag),
  deactivateKeepAwake: (tag: string) => mockRelease(tag),
}));

import { useKeepScreenOnWithMap, type MapOnRideScreen } from '../../src/hooks/useKeepScreenOnWithMap';
import { setKeepScreenOn } from '../../src/map/keepScreenOn';
import { setMapsOn } from '../../src/map/mapsSwitch';

const RIDING: MapOnRideScreen = { recording: true, paused: false, stopping: false, mapVisible: true };
let appState: ((state: string) => void)[] = [];
let tree: TestRenderer.ReactTestRenderer;
function Field(props: MapOnRideScreen) {
  useKeepScreenOnWithMap(props);
  return null;
}
const show = (props: Partial<MapOnRideScreen> = {}) =>
  act(async () => {
    const field = <Field {...RIDING} {...props} />;
    if (tree) tree.update(field);
    else tree = TestRenderer.create(field);
  });
const phone = (state: string) =>
  act(async () => {
    AppState.currentState = state as never;
    appState.forEach((changed) => changed(state));
  });
/** Whether the screen is held now: one request more than releases. */
const held = () => mockKeep.mock.calls.length - mockRelease.mock.calls.length;

beforeEach(() => {
  Object.assign(mockViews, { grid: true, map: true });
  mockStored.clear();
  mockKeep.mockReset().mockResolvedValue(undefined);
  mockRelease.mockReset().mockResolvedValue(undefined);
  appState = [];
  AppState.currentState = 'active';
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, changed: (state: string) => void) => {
    appState.push(changed);
    return { remove: () => void (appState = appState.filter((one) => one !== changed)) };
  }) as never);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  setMapsOn(true);
  setKeepScreenOn(true);
});
afterEach(async () => {
  await act(async () => tree?.unmount());
  tree = undefined as never;
  jest.restoreAllMocks();
});

test('held while riding with the map in sight, under its own tag', async () => {
  await show();
  expect(mockKeep.mock.calls).toEqual([['ride-map']]);
  expect(mockRelease).not.toHaveBeenCalled();
});

test.each<[string, Partial<MapOnRideScreen>]>([
  ['on pause', { paused: true }],
  ['during STOP', { stopping: true }],
  ['on a screen with numbers, or after a failure of the map', { mapVisible: false }],
  ['once the ride is over', { recording: false }],
])('released %s, and held again after it', async (_when, props) => {
  await show();
  await show(props);
  expect(held()).toBe(0);
  expect(mockRelease).toHaveBeenLastCalledWith('ride-map');
  await show();
  expect(held()).toBe(1);
});

test('released outside the app and when the field is gone', async () => {
  await show();
  await phone('background');
  expect(held()).toBe(0);
  await phone('active');
  expect(held()).toBe(1);
  await act(async () => tree.unmount());
  tree = undefined as never;
  expect(held()).toBe(0);
});

test('released at once when the rider turns off the choice or the maps', async () => {
  await show();
  await act(async () => setKeepScreenOn(false));
  expect(held()).toBe(0);
  await act(async () => setKeepScreenOn(true));
  await act(async () => setMapsOn(false));
  expect(held()).toBe(0);
});

test.each(['grid', 'map'] as const)('never held while the constant of the %s is off', async (view) => {
  mockViews[view] = false;
  await show();
  expect(mockKeep).not.toHaveBeenCalled();
});

test.each([
  [
    'throws',
    () => {
      throw new Error('no activity');
    },
  ],
  ['rejects', () => Promise.reject(new Error('no activity'))],
])('a phone that %s breaks nothing: logged, and the next change is asked again', async (_how, broken) => {
  mockKeep.mockImplementation(broken);
  mockRelease.mockImplementation(broken);
  await show();
  await show({ paused: true });
  await show();
  expect([mockKeep.mock.calls.length, mockRelease.mock.calls.length]).toEqual([2, 1]);
  expect(console.warn).toHaveBeenCalledTimes(3);
});
