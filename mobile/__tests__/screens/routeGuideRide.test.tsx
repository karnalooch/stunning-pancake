/** The ride screen with a route being followed (#933, A0-2). */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

let mockEnabled = true;
jest.mock('../../src/ride/routeGuideSwitch', () => ({
  get ROUTE_GUIDE_ENABLED() {
    return mockEnabled;
  },
}));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireActual('react-native').View }));
jest.mock('../../src/theme/useAlpineFonts', () => ({ useAlpineFonts: () => undefined }));
jest.mock('../../src/hooks/useBatteryPct', () => ({ useBatteryPct: () => 80 }));
jest.mock('../../src/hooks/useGpsQuality', () => ({ useGpsQuality: () => 'good' }));
jest.mock('expo-location', () => ({ getLastKnownPositionAsync: async () => null }));
jest.mock('../../src/services/HapticService', () => ({ HapticService: { trigger: jest.fn() } }));
jest.mock('../../src/services/VoiceCueService', () => ({
  VoiceCueService: { setLanguage: jest.fn(), setEnabled: jest.fn(), speak: jest.fn(async () => undefined) },
}));
let mockBroken = false;
jest.mock('../../src/services/guideRouteStore', () => ({
  loadGuideRoute: jest.fn(async () => ({
    name: null,
    // A broken route: preparing it throws.
    segments: mockBroken ? null : [[{ lat: 0, lon: 0 }, { lat: 0.01, lon: 0 }]],
  })),
}));

import { RideAlpine } from '../../src/screens/alpine/RideAlpine';
import { loadGuideRoute } from '../../src/services/guideRouteStore';

let tree: TestRenderer.ReactTestRenderer;
const mount = async () => {
  await act(async () => {
    tree = TestRenderer.create(<RideAlpine isRecording gpsSignal accountId={1} />);
  });
};
const has = (testID: string) => tree.root.findAllByProps({ testID }).length > 0;
afterEach(() => act(() => tree.unmount()));
beforeEach(() => {
  mockEnabled = true;
  mockBroken = false;
  jest.mocked(loadGuideRoute).mockClear();
});

test('with a route the ride screen says it follows one', async () => {
  await mount();
  expect(has('route-guide')).toBe(true);
  expect(has('ride-stop-button')).toBe(true);
});

test('a route that cannot be prepared leaves the ride screen as without one', async () => {
  mockBroken = true;
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  await mount();
  expect(has('route-guide')).toBe(false);
  expect(has('ride-stop-button')).toBe(true);
});

test('switched off: the store is not asked', async () => {
  mockEnabled = false;
  await mount();
  expect(loadGuideRoute).not.toHaveBeenCalled();
  expect(has('route-guide')).toBe(false);
});
