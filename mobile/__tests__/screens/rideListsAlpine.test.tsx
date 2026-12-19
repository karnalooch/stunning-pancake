/** History, one ride, GPS checks and the settings list in the new look. */
import React from 'react';
import { Linking } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('react-native-safe-area-context', () =>
  jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../../src/hooks/useMotionPolicy', () => ({ useMotionPolicy: () => ({ allowSpriteAnim: false }) }));
jest.mock('../../src/components/RideMapView', () => ({ RideMapView: () => null }));
let mockStats: Record<string, unknown>;
jest.mock('../../src/hooks/useRiderStats', () => ({ useRiderStats: () => mockStats }));
const mockGetDetail = jest.fn();
jest.mock('../../src/services/api', () => ({ ActivityService: { getDetail: (id: number) => mockGetDetail(id) } }));
let mockCached: unknown[] | null = null;
jest.mock('../../src/services/OfflineCacheService', () => ({ OfflineCacheService: { getHistory: () => mockCached } }));
const mockSync = { pendingPoints: 0, ingestPaused: false, pauseUntil: 0 };
jest.mock('../../src/services/GpsSyncManager', () => ({
  getGpsSyncStatus: () => ({ ...mockSync }),
  isRideTrackingActive: () => false,
}));
const mockBackground = jest.fn();
jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: async () => ({ status: 'granted' }),
  getBackgroundPermissionsAsync: () => mockBackground(),
  hasStartedLocationUpdatesAsync: async () => false,
}));

import { ActivityAlpine } from '../../src/screens/alpine/ActivityAlpine';
import { GpsAlpine } from '../../src/screens/alpine/GpsAlpine';
import { HistoryAlpine } from '../../src/screens/alpine/HistoryAlpine';
import { SettingsAlpine } from '../../src/screens/alpine/SettingsAlpine';
import { RiderPreferencesService } from '../../src/services/RiderPreferencesService';

const RIDE = {
  id: 7, type: 'BIKE', distance: 12400, duration: 3600, start_time: '2026-07-01T08:00:00Z',
  is_verified: false, rejection_reason: null,
};
let tree: TestRenderer.ReactTestRenderer;
const settle = () =>
  act(async () => {
    for (let i = 0; i < 5; i += 1) await new Promise((r) => setImmediate(r));
  });
async function show(element: React.ReactElement) {
  await act(async () => {
    tree = TestRenderer.create(element);
  });
  await settle();
}
const text = () =>
  tree.root.findAllByType('Text' as never).map((n) => [n.props.children].flat().join('')).join('|');
const find = (testID: string) => tree.root.findAllByProps({ testID })[0];
const press = async (testID: string) => {
  await act(async () => void find(testID)!.props.onPress());
  await settle();
};
const noop = () => undefined;
const NO_VERDICT = /weryfik|odrzuc|oczekuje|zalicz|Za szybko/i;

beforeEach(() => {
  mockStats = { items: [{ ...RIDE, rejection_reason: 'Za szybko' }], loading: false, offline: false, error: false, refresh: jest.fn() };
  mockCached = null;
  mockGetDetail.mockReset();
  mockBackground.mockReset().mockResolvedValue({ status: 'granted' });
});
afterEach(() => act(() => tree.unmount()));

describe('history', () => {
  test('opens a saved ride', async () => {
    const onOpenActivity = jest.fn();
    await show(<HistoryAlpine onBack={noop} onOpenActivity={onOpenActivity} />);
    expect(text()).toContain('Rower · 12,4 km');
    expect(text()).not.toMatch(NO_VERDICT);
    await press('training-activity-7');
    expect(onOpenActivity).toHaveBeenCalledWith(7);
  });

  test.each([
    ['empty', {}, true],
    ['loading', { loading: true }, false],
    ['error', { error: true }, false],
  ])('%s has its own answer', async (_name, state, saysEmpty) => {
    mockStats = { ...mockStats, items: [], ...state };
    await show(<HistoryAlpine onBack={noop} onOpenActivity={noop} />);
    expect(text().includes('Jeszcze bez przejazdów')).toBe(saysEmpty);
    expect(find('training-log-retry') !== undefined).toBe('error' in state);
  });
});

describe('one ride', () => {
  test('a ride refused by the server: distance, time and map, no word about verification', async () => {
    mockGetDetail.mockResolvedValue({
      ...RIDE, rejection_reason: 'Za szybko', route_coords: [[21, 52], [21.01, 52.01]],
    });
    await show(<ActivityAlpine activityId={7} onBack={noop} />);
    expect(text()).toContain('12,40 km');
    expect(text()).toContain('01:00:00');
    expect(text()).toContain('12,4 km/h');
    expect(text()).not.toMatch(NO_VERDICT);
    expect(find('activity-detail-route-map')).toBeDefined();
  });

  test('without coverage shows the copy from the phone and says the route is missing', async () => {
    mockGetDetail.mockRejectedValue(new Error('x'));
    mockCached = [RIDE];
    await show(<ActivityAlpine activityId={7} onBack={noop} />);
    expect(text()).toContain('12,40 km');
    expect(text()).toContain('Pokazujemy jazdy zapisane w telefonie.');
    expect(text()).toContain('Przebieg trasy nie jest zapisany');
    expect(find('activity-detail-route-map')).toBeUndefined();
  });

  test('a failure can be retried', async () => {
    mockGetDetail.mockRejectedValueOnce(new Error('x')).mockResolvedValueOnce({ ...RIDE, route_coords: [] });
    await show(<ActivityAlpine activityId={7} onBack={noop} />);
    await press('activity-detail-retry');
    expect(find('activity-detail-distance')).toBeDefined();
  });

  test('a damaged link asks the server for nothing', async () => {
    await show(<ActivityAlpine activityId={NaN} onBack={noop} />);
    expect(text()).toContain('Szczegóły aktywności są niedostępne.');
    expect(mockGetDetail).not.toHaveBeenCalled();
  });
});

describe('GPS', () => {
  test('no background permission: explains it and opens the phone settings', async () => {
    mockBackground.mockResolvedValue({ status: 'denied' });
    const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    await show(<GpsAlpine onBack={noop} onSendUnsent={noop} />);
    expect(text()).toContain('Telefon nie zapisze całej jazdy');
    await press('gps-open-phone-settings');
    expect(open).toHaveBeenCalledTimes(1);
    mockBackground.mockResolvedValue({ status: 'granted' });
    await press('gps-refresh');
    expect(find('gps-open-phone-settings')).toBeUndefined();
  });

  test('a failed check is not shown as a good one', async () => {
    mockBackground.mockRejectedValue(new Error('x'));
    await show(<GpsAlpine onBack={noop} onSendUnsent={noop} />);
    expect(text()).toContain('Nie udało się sprawdzić GPS.');
    expect(text()).not.toContain('Dozwolona');
  });

  test('counts unsent points again after sending has ended', async () => {
    const screen = (busy: boolean) => <GpsAlpine onBack={noop} onSendUnsent={noop} gpsRecoveryBusy={busy} />;
    mockSync.pendingPoints = 12;
    await show(screen(false));
    expect(find('gps-unsent')!.props.value).toBe('12');
    await act(async () => tree.update(screen(true)));
    expect(find('gps-send-unsent')!.props.busy).toBe(true);
    mockSync.pendingPoints = 0;
    await act(async () => tree.update(screen(false)));
    await settle();
    expect(find('gps-unsent')!.props.value).toBe('0');
  });
});

describe('settings', () => {
  const settings = (
    <SettingsAlpine username="rider" onBack={noop} onOpenHistory={noop} onOpenGps={noop} onSendUnsent={noop} onLogout={noop} />
  );

  test('switches tell their state and are stored', async () => {
    RiderPreferencesService.setVoiceCuesEnabled(true);
    await show(settings);
    const row = () =>
      tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'settings-voice-cues')[0]!.props;
    expect(row().accessibilityRole).toBe('switch');
    expect(row().accessibilityState.checked).toBe(true);
    await press('settings-voice-cues');
    expect(row().accessibilityState.checked).toBe(false);
    expect(RiderPreferencesService.isVoiceCuesEnabled()).toBe(false);
  });

  test('says who is signed in and offers no choice of the look', async () => {
    await show(settings);
    expect(text()).toContain('Zalogowano jako rider');
    expect(text()).not.toMatch(/wygląd/i);
  });
});
