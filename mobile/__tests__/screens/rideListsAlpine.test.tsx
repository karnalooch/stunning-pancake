/** History, one ride, GPS checks and the settings list in the new look. */
import React from 'react';
import { AccessibilityInfo, Linking } from 'react-native';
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
let mockOverdue = false;
const mockSync = { pendingPoints: 0, ingestPaused: false, pauseUntil: 0 };
jest.mock('../../src/services/GpsSyncManager', () => ({
  getGpsSyncStatus: () => ({ ...mockSync }),
  isRideTrackingActive: () => false,
  isTrackingRecoveryPending: () => mockOverdue,
}));
let mockGaps: Record<number, number> = {};
jest.mock('../../src/services/rideGaps', () => ({ getRideGapM: (id: number) => mockGaps[id] ?? 0 }));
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
import { useI18n } from '../../src/i18n/useI18n';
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
  mockOverdue = false;
  mockGaps = {};
  Object.assign(mockSync, { pendingPoints: 0, ingestPaused: false, pauseUntil: 0 });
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

  test('a part of the ride without a recording is told apart from the distance (#497)', async () => {
    mockGaps = { 7: 712 };
    mockStats = { ...mockStats, items: [RIDE, { ...RIDE, id: 8 }] };
    await show(<HistoryAlpine onBack={noop} onOpenActivity={noop} />);
    expect(text()).toContain('Rower · 12,4 km');
    expect(text().match(/ok\. 0,7 km bez zapisu/g)).toHaveLength(1);
    expect(tree.root.findAll((n) => /ok\. 0,7 km bez zapisu/.test(n.props.accessibilityLabel ?? ''))).not.toHaveLength(0);
    act(() => useI18n.getState().setLocale('en'));
    expect(text()).toContain('about 0.7 km not recorded');
    act(() => useI18n.getState().setLocale('pl'));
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

  test('starts with the newest ride; one without a date goes last', async () => {
    const at = (id: number, start_time: string | null) => ({ ...RIDE, id, start_time });
    const items = [at(1, '2026-06-01T08:00:00Z'), at(2, null), at(3, '2026-07-03T08:00:00Z'), at(4, '2026-07-01T08:00:00Z')];
    mockStats = { ...mockStats, items };
    await show(<HistoryAlpine onBack={noop} onOpenActivity={noop} />);
    const ids = tree.root
      .findAll((n) => typeof n.type === 'string' && /^training-activity-/.test(n.props.testID ?? ''))
      .map((n) => Number(n.props.testID.split('-').pop()));
    expect(ids).toEqual([3, 4, 1, 2]);
    expect(items.map((i) => i.id)).toEqual([1, 2, 3, 4]);
  });

  test('a retry shows loading at once, with nothing to press twice', async () => {
    mockStats = { ...mockStats, items: [], error: true, loading: true };
    await show(<HistoryAlpine onBack={noop} onOpenActivity={noop} />);
    expect(text()).toContain('Ładowanie');
    expect(find('training-log-retry')).toBeUndefined();
  });

  test('without coverage: says so and keeps the rides from the phone', async () => {
    mockStats = { ...mockStats, offline: true };
    await show(<HistoryAlpine onBack={noop} onOpenActivity={noop} />);
    expect(text()).toContain('Pokazujemy jazdy zapisane w telefonie.');
    expect(find('training-activity-7')).toBeDefined();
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

  test('a gap: its length, that it is not in the distance, and the straight line on the map (#497)', async () => {
    mockGaps = { 7: 712 };
    const route_coords = [[21, 52], [21.01, 52.01]];
    mockGetDetail.mockResolvedValue({ ...RIDE, route_coords });
    await show(<ActivityAlpine activityId={7} onBack={noop} />);
    expect(text()).toContain('12,40 km');
    expect(text()).toContain('ok. 0,7 km bez zapisu');
    expect(text()).toContain('nie ma w dystansie. Na mapie łączy go prosta linia.');
    act(() => tree.unmount());
    mockGetDetail.mockResolvedValue({ ...RIDE, route_coords: [] });
    await show(<ActivityAlpine activityId={7} onBack={noop} />);
    expect(text()).not.toContain('Na mapie');
    act(() => tree.unmount());
    mockGaps = {};
    await show(<ActivityAlpine activityId={7} onBack={noop} />);
    expect(find('activity-detail-gap')).toBeUndefined();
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

  test.each([
    ['nothing waits', {}, false, 'Nic nie czeka'],
    ['points wait', { pendingPoints: 12 }, true, 'Punkty czekające w telefonie: 12'],
    ['only the end of a ride waits', {}, true, 'Koniec jazdy czeka w telefonie'],
    ['sending is paused', { pendingPoints: 12, ingestPaused: true, pauseUntil: new Date(2026, 6, 1, 12, 40).getTime() }, true,
      'Wysyłanie wstrzymane do 12:40. Punkty czekające w telefonie: 12'],
  ])('%s: the row tells exactly that', async (_name, sync, overdue, detail) => {
    Object.assign(mockSync, sync);
    mockOverdue = overdue;
    await show(<GpsAlpine onBack={noop} onSendUnsent={noop} />);
    expect(find('gps-sending')!.props.detail).toBe(detail);
    expect(text()).not.toContain('Działa');
  });

  test('counts unsent points again after sending has ended', async () => {
    const screen = (busy: boolean) => <GpsAlpine onBack={noop} onSendUnsent={noop} gpsRecoveryBusy={busy} />;
    mockSync.pendingPoints = 12;
    await show(screen(false));
    expect(find('gps-sending')!.props.detail).toContain('12');
    await act(async () => tree.update(screen(true)));
    expect(find('gps-send-unsent')!.props.busy).toBe(true);
    mockSync.pendingPoints = 0;
    await act(async () => tree.update(screen(false)));
    await settle();
    expect(find('gps-sending')!.props.detail).toBe('Nic nie czeka');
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

  test('haptics: the switch is stored', async () => {
    RiderPreferencesService.setHapticsEnabled(true);
    await show(settings);
    expect(find('settings-haptics')!.props.checked).toBe(true);
    await press('settings-haptics');
    expect(find('settings-haptics')!.props.checked).toBe(false);
    expect(RiderPreferencesService.isHapticsEnabled()).toBe(false);
    await press('settings-haptics');
    expect(RiderPreferencesService.isHapticsEnabled()).toBe(true);
  });

  test('language: changes the whole screen and back', async () => {
    await show(settings);
    expect(find('settings-language')!.props.value).toBe('Polski');
    await press('settings-language');
    expect(useI18n.getState().locale).toBe('en');
    expect(text()).toContain('Signed in as rider');
    await press('settings-language');
    expect(text()).toContain('Zalogowano jako rider');
  });

  test('the result of sending stands right above the button and is read aloud once', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(noop);
    const message = { title: 'Część czeka', message: 'Jest w telefonie', variant: 'warning' as const };
    const screens = (rideEdgeMessage: typeof message | null) => (
      <>
        {React.cloneElement(settings, { rideEdgeMessage })}
        <GpsAlpine onBack={noop} onSendUnsent={noop} rideEdgeMessage={rideEdgeMessage} />
      </>
    );
    await show(screens(null));
    await act(async () => tree.update(screens(message)));
    expect(announce.mock.calls).toEqual([['Część czeka. Jest w telefonie']]);
    const all = text();
    for (const before of ['Część czeka|Jest w telefonie|Wyślij niewysłane', 'Jest w telefonie|Wyślij niewysłane'])
      expect(all.split(before)).toHaveLength(3);
    // Sending again gives a new answer, even with the same words.
    await act(async () => tree.update(screens({ ...message })));
    expect(announce).toHaveBeenCalledTimes(2);
    announce.mockRestore();
  });

  test('says who is signed in and offers no choice of the look', async () => {
    await show(settings);
    expect(text()).toContain('Zalogowano jako rider');
    expect(text()).not.toMatch(/wygląd/i);
  });
});
