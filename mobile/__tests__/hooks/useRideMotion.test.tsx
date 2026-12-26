/**
 * What the layout editor will get (#719, P1): when the ride begins to move, it already has the
 * number of that ride, so the layout from before the edit is kept for it. The editor is real.
 */
import 'react-native-gesture-handler/jestSetup';
import React from 'react';
import { Text } from 'react-native';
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
jest.mock('expo-location', () => ({ getLastKnownPositionAsync: async () => null }));

import { RideLayoutEditor } from '../../src/components/ride/layoutEditor/RideLayoutEditor';
import { useRideMotion } from '../../src/hooks/useRideMotion';
import { createDefaultScreenLayout, loadPreviousLayout, serializeScreenLayout } from '../../src/ride/screenLayout';

const kept = new Map<string, string>();
const storage = {
  getString: (key: string) => kept.get(key),
  set: (key: string, value: string) => void kept.set(key, value),
};
const NO_RIDE = { isRecording: false, ridePaused: false, rideId: null, liveDistanceKm: 0 };

type Ride = Parameters<typeof useRideMotion>[0];
function Host({ ride }: { ride: Ride }) {
  const { motion, rideId } = useRideMotion(ride, true);
  return (
    <RideLayoutEditor
      ride={motion}
      rideId={rideId}
      reading={null}
      onClose={() => undefined}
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
  expect(tree.root.findAllByType(Text)).toHaveLength(1); // the message that editing is over
  const previous = loadPreviousLayout(storage)!;
  expect(previous.rideId).toBe('501');
  expect(serializeScreenLayout(previous.layout)).toBe(serializeScreenLayout(createDefaultScreenLayout()));
  act(() => tree.unmount());
});
