/** "Turn the map on again" in Settings (#719, P6b): only after a crash and only with certainly no ride. */
import React from 'react';
import { AccessibilityInfo } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('react-native-safe-area-context', () =>
  jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../../src/ride/rideViews', () => ({ RIDE_GRID_ENABLED: false, RIDE_MAP_ENABLED: true }));
let mockRide: 'active' | 'paused' | 'unknown' | null;
jest.mock('../../src/services/GpsSyncManager', () => ({ getOpenRideState: () => mockRide }));
jest.mock('../../src/updates/appUpdate', () => ({
  useAppUpdate: () => ({ fix: null, step: 'idle', rideOpen: false }),
  installFix: jest.fn(),
}));
let mockStored: Map<string, string>;
jest.mock('../../src/bootstrap/storage', () => ({
  getAppStorage: () => ({
    getString: (key: string) => mockStored?.get(key),
    set: (key: string, value: string) => void mockStored.set(key, value),
    delete: (key: string) => mockStored.delete(key),
    contains: (key: string) => mockStored.has(key),
  }),
}));

import { useI18n } from '../../src/i18n/useI18n';
import { MAP_GUARD_KEY } from '../../src/map/mapCrashGuard';
import { setMapsOn } from '../../src/map/mapsSwitch';
import { SettingsAlpine } from '../../src/screens/alpine/SettingsAlpine';

const noop = () => undefined;
let tree: TestRenderer.ReactTestRenderer;
const show = () =>
  act(async () => {
    tree = TestRenderer.create(
      <SettingsAlpine
        onBack={noop}
        onOpenHistory={noop}
        onOpenGps={noop}
        onSendUnsent={noop}
        onOpenFontLicences={noop}
        onOpenLicences={noop}
        onOpenMapLicence={noop}
        onLogout={noop}
      />,
    );
  });
const row = () => tree.root.findAll((node) => node.props.testID === 'settings-map-again' && node.props.onPress)[0];
const stored = () => JSON.parse(mockStored.get(MAP_GUARD_KEY)!) as { held: boolean };

beforeEach(() => {
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(noop);
  mockRide = null;
  mockStored = new Map([[MAP_GUARD_KEY, JSON.stringify({ rideId: '7', failures: 1, held: true, running: false })]]);
  act(() => {
    useI18n.getState().setLocale('pl');
    setMapsOn(true);
  });
});
afterEach(() => {
  act(() => tree.unmount());
  jest.restoreAllMocks();
});

test('turns the map on again after a crash and goes', async () => {
  await show();
  await act(async () => row()!.props.onPress());
  expect(stored().held).toBe(false);
  expect(row()).toBeUndefined();
});

test.each(['active', 'paused', 'unknown'] as const)('is not offered with a ride %s', async (state) => {
  mockRide = state;
  await show();
  expect(row()).toBeUndefined();
});

test('does nothing when a ride began since it was drawn', async () => {
  await show();
  const press = row()!.props.onPress;
  mockRide = 'active';
  await act(async () => press());
  expect(stored().held).toBe(true);
});

test.each([
  ['the maps off', () => act(() => setMapsOn(false))],
  ['no crash', () => void mockStored.delete(MAP_GUARD_KEY)],
])('is not there with %s', async (_name, arrange) => {
  arrange();
  await show();
  expect(row()).toBeUndefined();
});
