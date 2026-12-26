/**
 * What the layout editor will get (#719, P1): when the ride begins to move, it already has the
 * number of that ride, so the layout from before the edit is kept for it. The editor is real.
 */
import 'react-native-gesture-handler/jestSetup';
import React from 'react';
import { AppState } from 'react-native';
import { State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 360, height: 800, scale: 3, fontScale: 1 }),
}));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View };
});
jest.mock('../../src/hooks/useBatteryPct', () => ({ useBatteryPct: () => 76 }));
let mockPosition: () => Promise<unknown> = async () => null;
jest.mock('expo-location', () => ({ getLastKnownPositionAsync: () => mockPosition() }));

import { RideLayoutEditor } from '../../src/components/ride/layoutEditor/RideLayoutEditor';
import { useRideMotion } from '../../src/hooks/useRideMotion';
import { createDefaultScreenLayout, loadPreviousLayout, serializeScreenLayout } from '../../src/ride/screenLayout';

const kept = new Map<string, string>();
const storage = {
  getString: (key: string) => kept.get(key),
  set: (key: string, value: string) => void kept.set(key, value),
};
const NO_RIDE = { isRecording: false, ridePaused: false, rideId: null, liveDistanceKm: 0 };

const onClose = jest.fn();
type Ride = Parameters<typeof useRideMotion>[0];
function Host({ ride }: { ride: Ride }) {
  const { motion, rideId } = useRideMotion(ride, true);
  return (
    <RideLayoutEditor
      ride={motion}
      rideId={rideId}
      reading={null}
      onClose={onClose}
      onError={(error) => {
        throw error;
      }}
      storage={storage}
    />
  );
}

test('from no ride to moving: the layout from before the edit is kept for the ride that began', async () => {
  let tree!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    tree = TestRenderer.create(<Host ride={NO_RIDE} />);
  });
  act(() => {
    fireGestureHandler(getByGestureTestId('layout-resize-distance'), [
      { state: State.BEGAN },
      { state: State.ACTIVE, translationX: 0, translationY: 0 },
      { translationX: 130, translationY: 0 },
      { state: State.END, translationX: 130, translationY: 0 },
    ]);
  });
  await act(async () => tree.update(<Host ride={{ ...NO_RIDE, isRecording: true, rideId: '501' }} />));

  expect(tree.root.findAllByProps({ testID: 'layout-editor' })).toHaveLength(0);
  expect(onClose.mock.calls).toEqual([['Ruszasz. Edycja zamknięta, zmiany są zapisane.']]);
  const previous = loadPreviousLayout(storage)!;
  expect(previous.rideId).toBe('501');
  expect(serializeScreenLayout(previous.layout)).toBe(serializeScreenLayout(createDefaultScreenLayout()));
  act(() => tree.unmount());
});

test('screen off on a stop without any way, the phone silent after it: standing, until the silence is too long', async () => {
  jest.useFakeTimers({ now: Date.parse('2026-12-26T10:00:00Z') });
  jest.spyOn(performance, 'now').mockImplementation(() => Date.now());
  const listeners = new Set<(state: string) => void>();
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, changed: (state: string) => void) => {
    listeners.add(changed);
    return { remove: () => void listeners.delete(changed) };
  }) as never);
  const appState = (state: string) => act(async () => listeners.forEach((changed) => changed(state)));
  const pass = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
  mockPosition = async () => ({
    coords: { latitude: 52, longitude: 21, accuracy: 5, speed: 0 },
    timestamp: Date.now(),
  });

  let seen = '';
  function Watch({ ride }: { ride: Ride }) {
    seen = useRideMotion(ride, true).motion;
    return null;
  }
  let tree!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    tree = TestRenderer.create(<Watch ride={{ isRecording: true, ridePaused: false, rideId: '501', liveDistanceKm: 1 }} />);
  });
  await pass(12_000);
  expect(seen).toBe('standing');

  await appState('background');
  await pass(60_000);
  mockPosition = () => new Promise(() => undefined);
  await appState('active');
  expect(seen).toBe('standing');
  await pass(4_000);
  expect(seen).toBe('standing');
  await pass(2_000);
  expect(seen).toBe('moving');

  act(() => tree.unmount());
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('the way of a break arrives after the return: moving at once, standing only after new proof', async () => {
  jest.useFakeTimers({ now: Date.parse('2026-12-26T10:00:00Z') });
  jest.spyOn(performance, 'now').mockImplementation(() => Date.now());
  const listeners = new Set<(state: string) => void>();
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, changed: (state: string) => void) => {
    listeners.add(changed);
    return { remove: () => void listeners.delete(changed) };
  }) as never);
  const appState = (state: string) => act(async () => listeners.forEach((changed) => changed(state)));
  const pass = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
  // Android tells 0 for a speed it does not know.
  mockPosition = async () => ({
    coords: { latitude: 52, longitude: 21, accuracy: 5, speed: 0 },
    timestamp: Date.now(),
  });

  let seen = '';
  function Watch({ km }: { km: number }) {
    seen = useRideMotion({ isRecording: true, ridePaused: false, rideId: '501', liveDistanceKm: km }, true).motion;
    return null;
  }
  let tree!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    tree = TestRenderer.create(<Watch km={1} />);
  });
  await pass(12_000);
  expect(seen).toBe('standing');

  await appState('background');
  await pass(60_000);
  await appState('active');
  expect(seen).toBe('standing'); // the screen still has the old distance
  await act(async () => tree.update(<Watch km={1.36} />));
  expect(seen).toBe('moving');
  await pass(2_000);
  expect(seen).toBe('moving');
  // 8 s of new readings without any way are a stop again.
  await pass(10_000);
  expect(seen).toBe('standing');

  act(() => tree.unmount());
  jest.useRealTimers();
  jest.restoreAllMocks();
});
