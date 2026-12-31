/** History, one ride, GPS checks and the settings list in the new look. */
import React from 'react';
import { AccessibilityInfo, AppState, Clipboard, Linking, Platform, StyleSheet } from 'react-native';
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
jest.mock('../../src/services/OfflineCacheService', () => ({
  OfflineCacheService: { currentOwner: () => ({ owner: 1, epoch: 0 }), historyAfter: async () => mockCached && { items: mockCached, savedAt: 0 } },
}));
let mockOverdue = false;
const mockSync = { pendingPoints: 0, ingestPaused: false, pauseUntil: 0, ridesWaitingForNumber: 0, refusedRides: 0 };
jest.mock('../../src/services/GpsSyncManager', () => ({
  getGpsSyncStatus: () => ({ ...mockSync }),
  isRideTrackingActive: () => false,
  getOpenRideState: () => null,
  isTrackingRecoveryPending: () => mockOverdue,
}));
jest.mock('../../src/services/gpsEncryptedStorage', () => ({ initializeGpsStorage: async () => ({}) }));
let mockGaps: Record<number, number> = {};
let mockGapS: number | undefined;
let mockIncomplete: number[] = [];
jest.mock('../../src/services/rideGaps', () => ({
  getRideGapM: (id: number) => mockGaps[id] ?? 0,
  getRideGap: (id: number) => ({ metres: mockGaps[id] ?? 0, seconds: mockGapS, ...(mockIncomplete.includes(id) && { incomplete: true }) }),
}));
let mockWaiting: unknown[] | null = [];
jest.mock('../../src/services/waitingRides', () => ({
  ...jest.requireActual('../../src/services/waitingRides'),
  listWaitingRides: () => mockWaiting,
}));
const mockBackground = jest.fn();
const mockForeground = jest.fn();
const mockBatterySaving = jest.fn();
jest.mock('expo-battery', () => ({ isBatteryOptimizationEnabledAsync: () => mockBatterySaving() }));
const mockNotifications = jest.fn();
jest.mock('expo-notifications', () => ({ getPermissionsAsync: () => mockNotifications() }));
const mockExpoConfig: Record<string, unknown> = { android: { package: 'com.example.app' } };
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { get expoConfig() { return mockExpoConfig; } },
}));
let mockInstalled: unknown;
jest.mock('expo', () => ({ requireOptionalNativeModule: () => ({ manifest: mockInstalled }) }));
jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: () => mockForeground(),
  getBackgroundPermissionsAsync: () => mockBackground(),
  hasStartedLocationUpdatesAsync: async () => false,
}));

// No ride: what a ride does to these maps is in `mapsDuringRide.test.tsx`.
jest.mock('../../src/map/useRideHoldsMaps', () => ({ useRideHoldsMaps: () => false }));
import { NetworkAppError } from '../../src/services/appError';
import { ActivityAlpine } from '../../src/screens/alpine/ActivityAlpine';
import { GpsAlpine } from '../../src/screens/alpine/GpsAlpine';
import { HistoryAlpine } from '../../src/screens/alpine/HistoryAlpine';
import { RideSummaryAlpine } from '../../src/screens/alpine/RideSummaryAlpine';
import { SettingsAlpine } from '../../src/screens/alpine/SettingsAlpine';
import { useI18n } from '../../src/i18n/useI18n';
import { setMapsOn, useMapsSwitch } from '../../src/map/mapsSwitch';
import { setActiveGpsOwner } from '../../src/services/gpsOwner';
import { WAITING_LIST_CHECK_MS } from '../../src/hooks/useWaitingRideList';
import { RiderPreferencesService } from '../../src/services/RiderPreferencesService';
import { useAppUpdate } from '../../src/updates/appUpdate';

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
  mockGapS = undefined;
  mockIncomplete = [];
  Object.assign(mockSync, { pendingPoints: 0, ingestPaused: false, pauseUntil: 0, ridesWaitingForNumber: 0, refusedRides: 0 });
  mockGetDetail.mockReset();
  mockBackground.mockReset().mockResolvedValue({ status: 'granted' });
  mockForeground.mockReset().mockResolvedValue({ status: 'granted', android: { accuracy: 'fine' } });
  mockBatterySaving.mockReset().mockResolvedValue(false);
  mockNotifications.mockReset().mockResolvedValue({ status: 'granted' });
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

  test('INC-01: only the ride that may be incomplete says so, also aloud and next to a known gap (#973)', async () => {
    mockIncomplete = [7];
    mockStats = { ...mockStats, items: [RIDE, { ...RIDE, id: 8 }] };
    await show(<HistoryAlpine onBack={noop} onOpenActivity={noop} />);
    expect(text().match(/zapis może być niepełny/g)).toHaveLength(1);
    expect(find('training-activity-7')!.props.detail).toMatch(/ · zapis może być niepełny$/);
    expect(tree.root.findAll((n) => /zapis może być niepełny/.test(n.props.accessibilityLabel ?? ''))).not.toHaveLength(0);
    act(() => useI18n.getState().setLocale('en'));
    expect(text()).toContain('recording may be incomplete');
    act(() => useI18n.getState().setLocale('pl'));
    act(() => tree.unmount());
    mockGaps = { 7: 712 };
    await show(<HistoryAlpine onBack={noop} onOpenActivity={noop} />);
    expect(text()).toContain('ok. 0,7 km bez zapisu · zapis może być niepełny');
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

  test('earlier activities of another kind stay, under their own names (#498)', async () => {
    const items = [{ ...RIDE, id: 8, type: 'RUN' }, { ...RIDE, id: 9, type: 'WALK' }];
    mockStats = { ...mockStats, items };
    await show(<HistoryAlpine onBack={noop} onOpenActivity={noop} />);
    expect(text()).toContain('Bieg · 12,4 km');
    expect(text()).toContain('Marsz · 12,4 km');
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

  test('the server failed: saved rides, and no word about the connection', async () => {
    mockStats = { ...mockStats, offline: true, noConnection: false };
    await show(<HistoryAlpine onBack={noop} onOpenActivity={noop} />);
    expect(text()).toContain('Zapisane dane');
    expect(text()).not.toContain('Brak połączenia');
  });
});

describe('history: rides still to be sent', () => {
  const WAITING = {
    id: -100, type: 'BIKE', startTime: '2026-07-02T08:00:00Z', endMs: Date.parse('2026-07-02T09:00:00Z'),
    distanceM: 8300, seconds: 2400,
  };
  const rows = () =>
    tree.root
      .findAll((n) => typeof n.type === 'string' && /^(training-activity|history-waiting)-/.test(n.props.testID ?? ''))
      .map((n) => n.props.testID);
  beforeEach(() => {
    setActiveGpsOwner(1);
    mockWaiting = [WAITING];
  });
  afterEach(() => {
    setActiveGpsOwner(null);
    mockWaiting = [];
    jest.useRealTimers();
  });

  test('OFF-T3: on top, marked, with the distance, the end and the time; also without the saved rides', async () => {
    mockStats = { ...mockStats, offline: true, savedAt: Date.parse('2026-07-01T10:00:00Z') };
    await show(<HistoryAlpine onBack={noop} onOpenActivity={noop} />);
    expect(rows()).toEqual(['history-waiting--100', 'training-activity-7']);
    expect(text()).toMatch(/Rower · 8,3 km\|Czeka na wysłanie · koniec: 2 lipca 2026.* · 00:40:00/);
    expect(text()).toMatch(/Pobrano: 1 lipca 2026/);
    act(() => tree.unmount());

    mockStats = { ...mockStats, items: [], offline: false, error: true, savedAt: null };
    await show(<HistoryAlpine onBack={noop} onOpenActivity={noop} />);
    expect(rows()).toEqual(['history-waiting--100']);
    expect(find('training-log-retry')).toBeDefined();
    expect(text()).not.toContain('Pobrano');
    act(() => tree.unmount());

    mockStats = { ...mockStats, error: false };
    await show(<HistoryAlpine onBack={noop} onOpenActivity={noop} />);
    expect(text()).not.toContain('Jeszcze bez przejazdów');
  });

  test('without a number or a distance: a dash, never a made up value', async () => {
    mockWaiting = [{ id: -100 }];
    await show(<HistoryAlpine onBack={noop} onOpenActivity={noop} />);
    expect(text()).toMatch(/Rower · —\|Czeka na wysłanie\|/);
  });

  test('another ride of the same type and start stays visible without a confirmed server ID', async () => {
    mockWaiting = [{ ...WAITING, startTime: RIDE.start_time }];
    await show(<HistoryAlpine onBack={noop} onOpenActivity={noop} />);
    expect(rows()).toEqual(['history-waiting--100', 'training-activity-7']);
  });

  test('OFF-T4: one row before and after sending; once sent the list is loaded again', async () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate'] });
    const refresh = jest.fn();
    mockStats = { ...mockStats, refresh };
    mockWaiting = [{ ...WAITING, serverId: 7 }];
    await show(<HistoryAlpine onBack={noop} onOpenActivity={noop} />);
    expect(rows()).toEqual(['history-waiting--100']);
    act(() => jest.advanceTimersByTime(WAITING_LIST_CHECK_MS));
    expect(refresh).not.toHaveBeenCalled();
    mockWaiting = null;
    act(() => jest.advanceTimersByTime(WAITING_LIST_CHECK_MS));
    expect(rows()).toEqual(['training-activity-7']);
    expect(refresh).not.toHaveBeenCalled();
    mockWaiting = [];
    act(() => jest.advanceTimersByTime(WAITING_LIST_CHECK_MS));
    expect(rows()).toEqual(['training-activity-7']);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  test('the same owner signing in again cannot refresh for a waiting row from the old session', async () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate'] });
    const refresh = jest.fn();
    mockStats = { ...mockStats, refresh };
    await show(<HistoryAlpine onBack={noop} onOpenActivity={noop} />);
    expect(rows()).toContain('history-waiting--100');

    mockWaiting = null;
    act(() => {
      setActiveGpsOwner(null);
      setActiveGpsOwner(1);
    });
    expect(rows()).not.toContain('history-waiting--100');
    mockWaiting = [];
    act(() => jest.advanceTimersByTime(WAITING_LIST_CHECK_MS));
    expect(refresh).not.toHaveBeenCalled();
  });

  test.each([
    ['there was none', []],
    ['the store was not open yet', null],
  ])('%s when the list was shown: a ride that waits later comes up by itself', async (_name, atFirst) => {
    jest.useFakeTimers({ doNotFake: ['setImmediate'] });
    const refresh = jest.fn();
    mockStats = { ...mockStats, items: [], refresh };
    mockWaiting = atFirst;
    await show(<HistoryAlpine onBack={noop} onOpenActivity={noop} />);
    expect(rows()).toEqual([]);
    act(() => jest.advanceTimersByTime(3 * WAITING_LIST_CHECK_MS));
    mockWaiting = [WAITING];
    act(() => jest.advanceTimersByTime(WAITING_LIST_CHECK_MS));
    expect(rows()).toEqual(['history-waiting--100']);
    expect(text()).not.toContain('Jeszcze bez przejazdów');
    expect(refresh).not.toHaveBeenCalled();
    // One is sent just when the next one ends: as many rows, and still loaded again.
    mockWaiting = [{ ...WAITING, id: -200 }];
    act(() => jest.advanceTimersByTime(WAITING_LIST_CHECK_MS));
    expect([rows(), refresh.mock.calls.length]).toEqual([['history-waiting--200'], 1]);
  });

  test('nobody is signed in any more: the row goes at once', async () => {
    await show(<HistoryAlpine onBack={noop} onOpenActivity={noop} />);
    act(() => setActiveGpsOwner(null));
    expect(rows()).toEqual(['training-activity-7']);
  });
});

describe('the time and the average of a ride with a pause (#617)', () => {
  // 10 km in 40 minutes, 10 of them not recorded, and 20 minutes of a pause.
  const ride = { ...RIDE, distance: 10_000, route_coords: [[21, 52], [21.01, 52.01]] };
  const label = (start: RegExp) =>
    tree.root.findAll((n) => start.test(n.props.accessibilityLabel ?? ''))[0]!.props.accessibilityLabel as string;
  beforeEach(() => {
    mockGaps = { 7: 3000 };
    mockGapS = 600;
  });

  test('the same in the summary, the saved ride and the history', async () => {
    const saved = { ...ride, duration: 2400, duration_without_pauses: true };
    const summary = { distanceKm: 10, unrecordedKm: 3, unrecordedS: 600, elapsedS: 2400, elevationGainM: 0 };
    await show(<RideSummaryAlpine finishState={{ kind: 'pending-finalization', summary, pendingUpload: 1 }} userId={7} />);
    expect(label(/^Czas jazdy/)).toMatch(/00:40:00$/);
    expect(label(/^Śr\. prędkość/)).toMatch(/ 20,0 km\/h$/);
    expect(text()).toContain('Średnia nie liczy czasu tej przerwy.');
    act(() => tree.unmount());

    mockGetDetail.mockResolvedValue(saved);
    await show(<ActivityAlpine activityId={7} onBack={noop} />);
    expect(label(/^Czas/)).toBe('Czas, 00:40:00');
    expect(label(/^Śr\. z postojami/)).toBe('Śr. z postojami, 20,0 km/h');
    expect(text()).toContain('Średnia nie liczy czasu tej przerwy.');
    act(() => tree.unmount());

    mockStats = { ...mockStats, items: [saved] };
    await show(<HistoryAlpine onBack={noop} onOpenActivity={noop} />);
    expect(text()).toContain(' · 00:40:00 · ok. 3,0 km');
  });

  test.each([undefined, false])('pauses not known (%p): says so, and the average is only the lowest one', async (flag) => {
    const old = { ...ride, duration: 3600, duration_without_pauses: flag };
    mockGetDetail.mockResolvedValue(old);
    await show(<ActivityAlpine activityId={7} onBack={noop} />);
    expect(label(/^Czas/)).toBe('Czas, 01:00:00, Może zawierać pauzy.');
    expect(label(/^Śr\. z postojami/)).toBe('Śr. z postojami, co najmniej 12,0 km/h');
    act(() => tree.unmount());
    mockStats = { ...mockStats, items: [old, { ...old, id: 8, duration: null }] };
    await show(<HistoryAlpine onBack={noop} onOpenActivity={noop} />);
    expect(text()).toContain(' · 01:00:00 (może z pauzami) · ok. 3,0 km');
    expect(text()).toMatch(/ · —(\||$)/);
  });
});

describe('the climb (#638)', () => {
  const label = (id: string) =>
    tree.root.findAll((n) => n.props.testID === id && n.props.accessibilityLabel)[0]!.props.accessibilityLabel as string;
  const summaryOf = (elevationGainM?: number) => ({
    kind: 'durable-success' as const,
    summary: { distanceKm: 12.4, elapsedS: 3600, elevationGainM },
  });

  test.each([
    [103, 'około 103 metrów'],
    [0, 'około 0 metrów'],
    [1, 'około 1 metra'],
    [2, 'około 2 metrów'],
  ])('%i m: the same in the summary and the saved ride', async (climb, spoken) => {
    await show(<RideSummaryAlpine finishState={summaryOf(climb)} userId={7} />);
    expect(label('ride-summary-elevation')).toBe(`Przewyższenie: ${spoken}`);
    expect(text()).toContain(`ok. ${climb}`);
    act(() => tree.unmount());
    mockGetDetail.mockResolvedValue({ ...RIDE, elevation_gain_m: climb });
    await show(<ActivityAlpine activityId={7} onBack={noop} />);
    expect(label('activity-detail-elevation')).toBe(`Przewyższenie, ${spoken}`);
    expect(text()).toContain(`ok. ${climb} m`);
  });

  test.each([undefined, null, 'x' as never])('not known (%p): a dash, read aloud as no data', async (climb) => {
    await show(<RideSummaryAlpine finishState={summaryOf(climb ?? undefined)} userId={7} />);
    expect(label('ride-summary-elevation')).toBe('Przewyższenie: brak danych');
    act(() => tree.unmount());
    mockGetDetail.mockResolvedValue({ ...RIDE, elevation_gain_m: climb });
    await show(<ActivityAlpine activityId={7} onBack={noop} />);
    expect(label('activity-detail-elevation')).toBe('Przewyższenie, brak danych');
    expect(text()).not.toContain('ok. ');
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

  test('maps off: the line of the route with the reason; one tap brings the map, the ride stays', async () => {
    mockGetDetail.mockResolvedValue({ ...RIDE, route_coords: [[21, 52], [21.01, 52.01]] });
    await show(<ActivityAlpine activityId={7} onBack={noop} />);
    expect(find('route-line')).toBeDefined();
    expect(text()).toContain('Mapy są wyłączone. Po włączeniu dostawca map OpenFreeMap zobaczy');
    await press('maps-turn-on');
    expect(find('route-line')).toBeUndefined();
    expect(find('activity-detail-route-map')).toBeDefined();
    expect(text()).toContain('12,40 km');
    act(() => setMapsOn(false));
    expect(find('route-line')).toBeDefined();
    expect(mockGetDetail).toHaveBeenCalledTimes(1);
  });

  test('a gap: its length, that it is not in the distance, and the straight line on the map (#497)', async () => {
    mockGaps = { 7: 712 };
    const route_coords = [[21, 52], [21.01, 52.01]];
    mockGetDetail.mockResolvedValue({ ...RIDE, route_coords });
    await show(<ActivityAlpine activityId={7} onBack={noop} />);
    expect(text()).toContain('12,40 km');
    expect(text()).toContain('ok. 0,7 km bez zapisu');
    const average = () =>
      tree.root.findAll((n) => /^Śr\. z postojami/.test(n.props.accessibilityLabel ?? ''))[0]!.props.accessibilityLabel as string;
    expect(average()).toMatch(/, nieznana, bo telefon nie zapisał części jazdy$/);
    expect(text()).not.toContain('km/h');
    expect(text()).toContain('nie ma w dystansie. Dlatego nie liczymy średniej prędkości. Łączy go prosta linia.');
    act(() => tree.unmount());
    mockGetDetail.mockResolvedValue({ ...RIDE, route_coords: [] });
    await show(<ActivityAlpine activityId={7} onBack={noop} />);
    expect(text()).not.toContain('Na mapie');
    act(() => tree.unmount());
    // 12.4 km in an hour with 24 minutes not recorded.
    mockGapS = 1440;
    await show(<ActivityAlpine activityId={7} onBack={noop} />);
    expect(average()).toMatch(/20,7 km\/h$/);
    expect(text()).not.toContain('Dlatego nie liczymy');
    act(() => tree.unmount());
    mockGaps = {};
    await show(<ActivityAlpine activityId={7} onBack={noop} />);
    expect(find('activity-detail-gap')).toBeUndefined();
    expect(average()).toMatch(/\d km\/h$/);
  });

  test('INC-01: a ride that may be incomplete says so, and which numbers may be too low (#973)', async () => {
    mockIncomplete = [7];
    mockGetDetail.mockResolvedValue(RIDE);
    await show(<ActivityAlpine activityId={7} onBack={noop} />);
    expect(text()).toContain('12,40 km');
    expect(text()).toContain('Zapis może być niepełny');
    expect(text()).toContain('Dystans i średnia mogą być zaniżone.');
    expect(find('activity-detail-gap')).toBeUndefined();
    act(() => tree.unmount());
    // With a gap of an unknown time there is no average to speak of.
    mockGaps = { 7: 712 };
    await show(<ActivityAlpine activityId={7} onBack={noop} />);
    expect(text()).toContain('ok. 0,7 km bez zapisu');
    expect(text()).toContain('Dystans może być zaniżony.');
    expect(text()).not.toContain('średnia mogą');
    act(() => tree.unmount());
    mockGaps = {};
    mockIncomplete = [8];
    await show(<ActivityAlpine activityId={7} onBack={noop} />);
    expect(find('activity-detail-incomplete')).toBeUndefined();
    expect(text()).not.toContain('niepełny');
  });

  test('without coverage shows the copy from the phone and says the route is missing', async () => {
    mockGetDetail.mockRejectedValue(new NetworkAppError('x'));
    mockCached = [RIDE];
    await show(<ActivityAlpine activityId={7} onBack={noop} />);
    expect(text()).toContain('12,40 km');
    expect(text()).toContain('Pokazujemy jazdy zapisane w telefonie.');
    expect(text()).toContain('Brak połączenia z serwerem');
    expect(text()).toContain('Przebieg trasy nie jest zapisany');
    expect(find('activity-detail-route-map')).toBeUndefined();
  });

  test('the server failed: the saved copy, and no word about the connection', async () => {
    mockGetDetail.mockRejectedValue(new NetworkAppError('x', { status: 500 }));
    mockCached = [RIDE];
    await show(<ActivityAlpine activityId={7} onBack={noop} />);
    expect(text()).toContain('12,40 km');
    expect(text()).toContain('Zapisane dane');
    expect(text()).toContain('Nie udało się pobrać trasy. Spróbuj jeszcze raz za chwilę.');
    expect(text()).not.toMatch(/Brak połączenia|Połącz się/);
  });

  test('a failure can be retried', async () => {
    mockGetDetail.mockRejectedValueOnce(new Error('x')).mockResolvedValueOnce({ ...RIDE, route_coords: [] });
    await show(<ActivityAlpine activityId={7} onBack={noop} />);
    await press('activity-detail-retry');
    expect(find('activity-detail-distance')).toBeDefined();
  });

  test('a ride that has only a number of the phone is never opened from the history', async () => {
    await show(<ActivityAlpine activityId={-1_700_000_000} onBack={noop} />);
    expect(text()).toContain('Szczegóły aktywności są niedostępne.');
    expect(mockGetDetail).not.toHaveBeenCalled();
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
    await press('gps-location-open');
    expect(open).toHaveBeenCalledTimes(1);
    mockBackground.mockResolvedValue({ status: 'granted' });
    await press('gps-refresh');
    expect(find('gps-location')).toBeUndefined();
  });

  test('a failed check is not shown as a good one', async () => {
    mockBackground.mockRejectedValue(new Error('x'));
    await show(<GpsAlpine onBack={noop} onSendUnsent={noop} />);
    expect(text()).toContain('Nie udało się sprawdzić GPS.');
    expect(text()).not.toContain('Dozwolona');
  });

  test.each([
    ['nothing waits', {}, false, 'Nic nie czeka'],
    ['a ride started without coverage waits for its number', { ridesWaitingForNumber: 1 }, false,
      'Nic nie czeka. Jazda zaczęta bez zasięgu czeka na numer z serwera'],
    ['the server refused a ride', { refusedRides: 2 }, false,
      'Nic nie czeka. Jazdy, których serwer nie przyjął (spróbuję ponownie, „Wyślij teraz” sprawdza od razu): 2'],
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

describe('phone settings that can interrupt a ride', () => {
  const os = Platform.OS;
  const problems = () => ['gps-location', 'gps-precise', 'gps-battery', 'gps-notifications'].filter((id) => find(id));
  const value = (id: string) => find(id)!.props.value ?? find(id)!.props.detail;
  const screen = <GpsAlpine onBack={noop} onSendUnsent={noop} />;
  beforeEach(() => {
    Platform.OS = 'android';
    jest.clearAllMocks();
  });
  afterEach(() => {
    Platform.OS = os;
    jest.restoreAllMocks();
  });

  test('all is well: no problem is shown, the advice says that the app cannot check it', async () => {
    await show(screen);
    expect(problems()).toEqual([]);
    expect([value('gps-battery-row'), value('gps-notifications-row')]).toEqual(['Wyłączone dla 4VELO', 'Dozwolone']);
    expect(text()).toContain('Tych ustawień aplikacja nie umie odczytać.');
    expect(text()).toContain('Ekran blokady');
  });

  // Jest does not lay text out: this checks the rule that gives a label the whole row, not the pixels.
  test.each([
    [360, 1, false],
    [384, 1.15, false],
    [360, 1.3, true],
    [360, 1.5, true],
    [384, 1.5, true],
  ])('%i dp, text %f: every label has the whole row only with large text', async (width, fontScale, whole) => {
    jest
      .spyOn(require('react-native'), 'useWindowDimensions')
      .mockReturnValue({ width, height: 780, scale: 3, fontScale });
    await show(screen);
    const labels = [
      'Lokalizacja przy otwartej aplikacji',
      'Dokładna lokalizacja',
      'Lokalizacja w tle',
      'Oszczędzanie baterii',
      'Powiadomienia',
      'Zapis w tle',
    ];
    for (const label of labels) {
      const node = tree.root.findAll((n) => (n.type as unknown) === 'Text' && n.props.children === label)[0]!;
      // The row that holds the label: with large text its value is under the label, not beside it.
      let row = node.parent!;
      while (row.props.label !== label) row = row.parent!;
      expect([label, row.props.value === undefined, typeof row.props.detail === 'string']).toEqual([label, whole, whole]);
      expect(node.props.numberOfLines).toBeUndefined();
      expect(node.props.allowFontScaling).not.toBe(false);
    }
  });

  test.each([
    ['Xiaomi', 'Redmi', /Autostart w tle.*brak ograniczeń/, /nigdy nie są usypiane/],
    ['Xiaomi', 'POCO', /Autostart w tle.*brak ograniczeń/, /nigdy nie są usypiane/],
    ['samsung', 'samsung', /nigdy nie są usypiane/, /Autostart/],
    ['motorola', 'motorola', /Ekran blokady/, /Autostart|nigdy nie są usypiane/],
    [undefined, undefined, /Ekran blokady/, /Autostart|nigdy nie są usypiane/],
  ])('%s %s: steps only for this brand', async (Manufacturer, Brand, shown, hidden) => {
    const constants = jest.spyOn(Platform, 'constants', 'get').mockReturnValue({ Manufacturer, Brand } as never);
    await show(screen);
    constants.mockRestore();
    expect(text()).toMatch(shown);
    expect(text()).not.toMatch(hidden);
    expect(text()).toContain('mogą się trochę różnić');
  });

  test('battery saving: only this problem, and the way to the page of the app', async () => {
    mockBatterySaving.mockResolvedValue(true);
    const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    await show(screen);
    expect(problems()).toEqual(['gps-battery']);
    expect(value('gps-battery-row')).toBe('Włączone dla 4VELO');
    await press('gps-battery-open');
    expect(open).toHaveBeenCalledTimes(1);
    expect(find('gps-battery-where')).toBeUndefined();
  });

  test('only an approximate location: said in plain words, gone after it is changed in the settings', async () => {
    mockForeground.mockResolvedValue({ status: 'granted', android: { accuracy: 'coarse' } });
    const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    await show(screen);
    expect(problems()).toEqual(['gps-precise']);
    expect(text()).toContain('Dokładna lokalizacja jest wyłączona|Bez niej trasa się nie zapisze.');
    expect(value('gps-precise-row')).toBe('Wyłączona');
    await press('gps-precise-open');
    expect(open).toHaveBeenCalledTimes(1);
    mockForeground.mockResolvedValue({ status: 'granted', android: { accuracy: 'fine' } });
    await press('gps-refresh');
    expect(problems()).toEqual([]);
    expect(value('gps-precise-row')).toBe('Włączona');
  });

  test.each([undefined, { accuracy: 'none' }])('the phone does not tell how precise it is (%j): not called good', async (android) => {
    mockForeground.mockResolvedValue({ status: 'granted', android });
    await show(screen);
    expect(problems()).toEqual([]);
    expect(value('gps-precise-row')).toBe('Nie udało się sprawdzić');
  });

  test('no location at all: one problem, without a word about precision', async () => {
    mockForeground.mockResolvedValue({ status: 'denied', android: { accuracy: 'none' } });
    await show(screen);
    expect(problems()).toEqual(['gps-location']);
    expect(find('gps-precise-row')).toBeUndefined();
  });

  test.each(['denied', 'undetermined'])('notifications %s: only this problem, and the way to their page', async (status) => {
    mockNotifications.mockResolvedValue({ status });
    const open = jest.spyOn(Linking, 'sendIntent').mockResolvedValue(undefined);
    await show(screen);
    expect(problems()).toEqual(['gps-notifications']);
    await press('gps-notifications-open');
    expect(open).toHaveBeenCalledWith('android.settings.APP_NOTIFICATION_SETTINGS', [
      { key: 'android.provider.extra.APP_PACKAGE', value: 'com.example.app' },
    ]);
  });

  test('the phone has no page for notifications: the page of the app opens instead', async () => {
    mockNotifications.mockResolvedValue({ status: 'denied' });
    jest.spyOn(Linking, 'sendIntent').mockRejectedValue(new Error('x'));
    const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    await show(screen);
    await press('gps-notifications-open');
    expect(open).toHaveBeenCalledTimes(1);
    expect(find('gps-notifications-where')).toBeUndefined();
  });

  test('settings that do not open: says where to look', async () => {
    mockBackground.mockResolvedValue({ status: 'denied' });
    mockBatterySaving.mockResolvedValue(true);
    mockNotifications.mockResolvedValue({ status: 'denied' });
    jest.spyOn(Linking, 'sendIntent').mockRejectedValue(new Error('x'));
    jest.spyOn(Linking, 'openSettings').mockRejectedValue(new Error('x'));
    await show(screen);
    expect(problems()).toHaveLength(3);
    for (const [id, where] of [
      ['gps-location', 'zgodę na lokalizację'],
      ['gps-battery', 'baterię'],
      ['gps-notifications', 'powiadomienia'],
    ] as const) {
      await press(`${id}-open`);
      expect(find(`${id}-where`)!.props.children).toMatch(new RegExp(`Nie udało się otworzyć.*${where}`));
    }
  });

  test('the phone does not answer: neither good nor bad, and the rest is shown', async () => {
    mockBatterySaving.mockRejectedValue(new Error('x'));
    mockNotifications.mockRejectedValue(new Error('x'));
    await show(screen);
    expect(problems()).toEqual([]);
    expect([value('gps-battery-row'), value('gps-notifications-row')]).toEqual([
      'Nie udało się sprawdzić',
      'Nie udało się sprawdzić',
    ]);
    expect(text()).toContain('Dozwolona');
  });

  test('back from the settings: the problem goes away by itself', async () => {
    const listeners: ((s: string) => void)[] = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, cb: (s: string) => void) => {
      listeners.push(cb);
      return { remove: noop };
    }) as never);
    mockBatterySaving.mockResolvedValue(true);
    await show(screen);
    expect(problems()).toEqual(['gps-battery']);
    mockBatterySaving.mockResolvedValue(false);
    await act(async () => listeners.forEach((cb) => cb('active')));
    await settle();
    expect(problems()).toEqual([]);
  });

  test('iOS has no such battery setting: no row and no advice about it', async () => {
    Platform.OS = 'ios';
    await show(screen);
    expect(find('gps-battery-row')).toBeUndefined();
    expect(find('gps-tips')).toBeUndefined();
    expect(mockBatterySaving).not.toHaveBeenCalled();
  });
});

describe('settings', () => {
  const settings = (
    <SettingsAlpine username="rider" onBack={noop} onOpenHistory={noop} onOpenGps={noop} onSendUnsent={noop} onOpenFontLicences={noop} onOpenMapLicence={noop} onOpenLicences={noop} onLogout={noop} />
  );

  test('the grid is on in this build: its layout and the simple ride screen are offered (#719)', async () => {
    await show(settings);
    expect(find('settings-ride-layout')).toBeDefined();
    expect(find('settings-simple-ride')).toBeDefined();
    expect(find('settings-keep-screen-on')).toBeDefined();
  });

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

  test('maps: off at first, the reason stands in the row, and one tap turns them on and off', async () => {
    await show(settings);
    const row = () => find('settings-maps')!.props;
    expect([row().checked, row().value]).toEqual([false, 'Wył.']);
    expect(row().detail).toContain('Dostawca map OpenFreeMap zobaczy adres IP telefonu i oglądany obszar');
    // The screen reader reads the label of the switch instead of the texts inside it.
    const [shown] = tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'settings-maps');
    expect(shown!.props.accessibilityLabel).toBe(`Mapy, ${row().detail}`);
    await press('settings-maps');
    expect([row().checked, row().value, useMapsSwitch.getState().on]).toEqual([true, 'Wł.', true]);
    await press('settings-maps');
    expect([row().checked, useMapsSwitch.getState().on]).toEqual([false, false]);
  });

  test('maps that could not be stored as off: the screen says it holds only until the app is closed', async () => {
    await show(settings);
    expect(find('settings-maps-unsaved')).toBeUndefined();
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(noop);
    announce.mockClear();
    await act(async () => useMapsSwitch.setState({ on: false, offNotSaved: true }));
    expect(text()).toContain('Telefon nie zapisał wyłączenia map. Mapy są wyłączone do zamknięcia aplikacji.');
    expect(announce.mock.calls).toEqual([[expect.stringContaining('Telefon nie zapisał wyłączenia map.')]]);
    announce.mockRestore();
    await press('settings-maps');
    expect(find('settings-maps-unsaved')).toBeUndefined();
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

  describe('about the app', () => {
    const spoken = () =>
      tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'settings-build')[0]!.props.accessibilityLabel;
    let copy: jest.SpyInstance;
    let announce: jest.SpyInstance;
    beforeEach(() => {
      copy = jest.spyOn(Clipboard, 'setString').mockImplementation(noop);
      announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(noop);
    });
    afterEach(() => {
      copy.mockRestore();
      announce.mockRestore();
      mockInstalled = undefined;
      delete mockExpoConfig.version;
      delete mockExpoConfig.extra;
      act(() => useI18n.getState().setLocale('pl'));
    });

    test('"Send feedback" opens the form, during a ride it only says when', async () => {
      const onReport = jest.fn();
      await show(React.cloneElement(settings, { onReport }));
      await press('settings-report');
      expect(onReport).toHaveBeenCalledTimes(1);
      await show(settings);
      expect(find('settings-report')!.props.onPress).toBeUndefined();
      expect(text()).toContain('Zgłoś uwagę|Dostępne po zakończeniu jazdy.');
    });

    test('shows the version, the build number and the code, and copies them', async () => {
      Object.assign(mockExpoConfig, { version: '0.3.14', extra: { build: { number: 9, sha: '7979510' } } });
      mockInstalled = JSON.stringify(mockExpoConfig);
      await show(settings);
      expect(text()).toContain('|Wersja 0.3.14|Build: 9\nPoprawka: brak\nKod: 7979510|Kopiuj');
      expect(spoken()).toBe('Wersja 0.3.14, Kopiuj, Build: 9\nPoprawka: brak\nKod: 7979510');
      await press('settings-build');
      expect(copy).toHaveBeenCalledWith('4VELO 0.3.14 (9) 7979510');
      expect(announce).toHaveBeenLastCalledWith('Skopiowano');
      expect(find('settings-build')!.props.value).toBe('Skopiowano');
    });

    test('with a downloaded fix: the number stays that of the APK, the code is that of the fix', async () => {
      mockInstalled = JSON.stringify({ version: '0.3.14', extra: { build: { number: 9, sha: '7979510' } } });
      Object.assign(mockExpoConfig, { version: '0.3.14', extra: { build: { number: 12, patch: 2, sha: 'abcdef0' } } });
      await show(settings);
      expect(text()).toContain('Build: 9\nPoprawka: 2\nKod: abcdef0');
      await press('settings-build');
      expect(copy).toHaveBeenCalledWith('4VELO 0.3.14 (9.2) abcdef0');
    });

    test('a build without a number shows only what is known', async () => {
      Object.assign(mockExpoConfig, { version: '0.3.14', extra: {} });
      mockInstalled = '{broken';
      await show(settings);
      expect(text()).toContain('Wersja 0.3.14|Poprawka: brak|Kopiuj');
      expect(text()).not.toMatch(/Build:|Kod:|undefined/);
      await press('settings-build');
      expect(copy).toHaveBeenCalledWith('4VELO 0.3.14');
    });

    test.each([
      ['pl', '4VELO 0.3.14 (poprawka 2) abcdef0'],
      ['en', '4VELO 0.3.14 (patch 2) abcdef0'],
    ] as const)('a fix on a build without a number is copied in words (%s)', async (locale, line) => {
      Object.assign(mockExpoConfig, { version: '0.3.14', extra: { build: { patch: 2, sha: 'abcdef0' } } });
      mockInstalled = '{}';
      act(() => useI18n.getState().setLocale(locale));
      await show(settings);
      await press('settings-build');
      expect(copy).toHaveBeenCalledWith(line);
    });

    test('"Copied" goes away after a while, counted from the last press', async () => {
      await show(settings);
      jest.useFakeTimers();
      const value = () => find('settings-build')!.props.value;
      const copyNow = () => act(() => find('settings-build')!.props.onPress());
      copyNow();
      act(() => jest.advanceTimersByTime(2_000));
      copyNow();
      act(() => jest.advanceTimersByTime(2_000));
      expect(value()).toBe('Skopiowano');
      act(() => jest.advanceTimersByTime(1_000));
      expect(value()).toBe('Kopiuj');
      jest.useRealTimers();
    });

    test('a fix put off can still be installed from here; during a ride it only says when', async () => {
      await show(settings);
      expect(find('settings-fix')).toBeUndefined();
      act(() => useAppUpdate.setState({ fix: 2, hidden: true }));
      expect(find('settings-fix')!.props).toMatchObject({ label: 'Jest poprawka aplikacji.', value: 'Zainstaluj teraz' });
      expect(find('settings-fix')!.props.onPress).toBeDefined();
      act(() => useAppUpdate.setState({ rideOpen: true }));
      expect(find('settings-fix')!.props.onPress).toBeUndefined();
      expect(text()).toContain('Poprawkę zainstalujesz po zakończeniu jazdy.');
      act(() => useAppUpdate.setState({ fix: null, hidden: false, rideOpen: false }));
    });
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
