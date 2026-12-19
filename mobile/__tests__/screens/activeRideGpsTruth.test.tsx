/* eslint-env jest */
/** The ride screen: the GPS label and the banner about unsent points are two separate facts (#477). */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('react-native-unistyles', () => ({
  StyleSheet: {
    create: (styles: any) => (typeof styles === 'function' ? styles({ colors: {} }) : styles),
    absoluteFillObject: {},
  },
}));
jest.mock('../../src/components/RideMapView', () => ({ RideMapView: () => null }));
jest.mock('../../src/components/ride/RideActionBar', () => ({ RideActionBar: () => null }));
jest.mock('../../src/components/ride/RideNavigationHint', () => ({ RideNavigationHint: () => null }));
jest.mock('../../src/components/ride/DataFieldGrid', () => ({ DataFieldGrid: () => null }));
jest.mock('../../src/components/ride/RideStatusBar', () => ({ RideStatusBar: () => null }));
jest.mock('../../src/components/GpsRecoveryBanner', () => ({ GpsRecoveryBanner: () => null }));
jest.mock('../../src/screens/RidePausedScreen', () => ({ RidePausedScreen: () => null }));
jest.mock('../../src/hooks/useBatteryPct', () => ({ useBatteryPct: () => null }));
jest.mock('../../src/services/VoiceCueService', () => ({
  VoiceCueService: { setLanguage: () => undefined, setEnabled: () => undefined, speak: async () => undefined },
}));
jest.mock('../../src/services/RiderPreferencesService', () => ({
  RiderPreferencesService: { isVoiceCuesEnabled: () => false },
}));

import { DataFieldGrid } from '../../src/components/ride/DataFieldGrid';
import { RideStatusBar } from '../../src/components/ride/RideStatusBar';
import { GpsRecoveryBanner } from '../../src/components/GpsRecoveryBanner';
import { ActiveRideHUDScreen } from '../../src/screens/ActiveRideHUDScreen';

test.each([
  [true, true],
  [true, false],
  [false, true],
  [false, false],
])('GPS signal %s, points waiting %s: each is shown as it is', (gpsSignal, waiting) => {
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => {
    tree = TestRenderer.create(
      // The last position stays known after the signal is lost.
      <ActiveRideHUDScreen gpsSignal={gpsSignal} gpsRecoveryVisible={waiting} liveCoord={[21, 52]} />,
    );
  });
  expect(tree.root.findByType(RideStatusBar).props.gpsLocked).toBe(gpsSignal);
  expect(tree.root.findByType(DataFieldGrid).props.metrics.gpsPending).toBe(!gpsSignal);
  expect(tree.root.findByType(GpsRecoveryBanner).props.visible).toBe(waiting);
  act(() => tree.unmount());
});
