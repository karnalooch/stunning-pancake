/** Tab "Odkrywaj": the route of the last ride, and what is said when it is not there (#515). */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('react-native-safe-area-context', () =>
  jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
const mockFocused = new Set<() => void>();
const mockFocus = () => mockFocused.forEach((effect) => effect());
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (effect: () => void) => {
    const { useEffect } = jest.requireActual('react');
    useEffect(() => {
      mockFocused.add(effect);
      effect();
      return () => void mockFocused.delete(effect);
    }, [effect]);
  },
}));
jest.mock('../../src/components/DevEnvironmentBanner', () => ({ DevEnvironmentBanner: () => null }));
jest.mock('../../src/hooks/useMotionPolicy', () => ({ useMotionPolicy: () => ({ allowSpriteAnim: false }) }));
const mockMap = jest.fn((_props: Record<string, unknown>) => null);
jest.mock('../../src/components/RideMapView', () => ({
  RideMapView: (props: Record<string, unknown>) => mockMap(props),
}));
let mockStats: Record<string, unknown>;
jest.mock('../../src/hooks/useRiderStats', () => ({ useRiderStats: () => mockStats }));
const mockDetail = jest.fn();
jest.mock('../../src/services/api', () => ({ ActivityService: { getDetail: (id: number) => mockDetail(id) } }));
let mockWaiting: number | null = null;
jest.mock('../../src/services/GpsSyncManager', () => ({ lastMomentOfWaitingRides: () => mockWaiting }));
jest.mock('../../src/services/gpsOwner', () => ({
  getActiveGpsOwner: () => 1,
  subscribeActiveGpsOwner: () => () => undefined,
}));
jest.mock('../../src/services/HapticService', () => ({ HapticService: { trigger: jest.fn() } }));

import { useI18n } from '../../src/i18n/useI18n';
import { DiscoverAlpine } from '../../src/screens/alpine/DiscoverAlpine';
import { NetworkAppError } from '../../src/services/appError';

const RIDE = { id: 7, type: 'BIKE', distance: 12400, duration: 2730, start_time: '2026-07-01T08:00:00Z', end_time: '2026-07-01T09:00:00Z' };
const ROUTE = [[10, 10], [10.01, 10.01], [10.02, 10]]; // made up
const refresh = jest.fn(async () => undefined);
const props = { onOpenSettings: jest.fn(), onOpenStartRide: jest.fn(), onOpenActivity: jest.fn(), onOpenHistory: jest.fn() };

let tree: TestRenderer.ReactTestRenderer | undefined;
const close = () => {
  act(() => tree?.unmount());
  tree = undefined;
};
async function discover(stats: Record<string, unknown> = {}, extra: Partial<React.ComponentProps<typeof DiscoverAlpine>> = {}) {
  close();
  mockStats = { latest: RIDE, loading: false, offline: false, error: false, noConnection: false, refresh, ...stats };
  await act(async () => {
    tree = TestRenderer.create(<DiscoverAlpine {...props} {...extra} />);
  });
}
const found = (testID: string) => tree!.root.findAllByProps({ testID });
const has = (testID: string) => found(testID).length > 0;
const text = () => tree!.root.findAllByType('Text' as never).map((n) => [n.props.children].flat().join('')).join('|');
const press = (testID: string) => act(async () => found(testID).find((n) => n.props.onPress)!.props.onPress());

beforeEach(() => {
  jest.clearAllMocks();
  mockWaiting = null;
  mockDetail.mockReset().mockResolvedValue({ route_coords: ROUTE });
  act(() => useI18n.getState().setLocale('pl'));
});
afterEach(close);

test('the whole route with its ends, the ride below and the history', async () => {
  await discover();
  expect(mockDetail.mock.calls).toEqual([[7]]);
  expect(mockMap.mock.lastCall![0]).toMatchObject({ routeCoordinates: ROUTE, showRouteEnds: true, showRiderMarker: false });
  expect(text()).toContain('Twoja ostatnia trasa');
  expect(text()).toContain('12,4 km');
  await press('discover-last-ride');
  await press('discover-history');
  await press('discover-screen-settings');
  expect(props.onOpenActivity).toHaveBeenCalledWith(7);
  expect(props.onOpenHistory).toHaveBeenCalledTimes(1);
  expect(props.onOpenSettings).toHaveBeenCalledTimes(1);
});

test('no ride yet: says so and leads to a ride, unless one is being recorded', async () => {
  await discover({ latest: null });
  expect(text()).toContain('Trasa pojawi się po pierwszej jeździe.');
  expect([has('discover-history'), has('discover-map')]).toEqual([false, false]);
  expect(mockDetail).not.toHaveBeenCalled();
  await press('discover-start-ride');
  expect(props.onOpenStartRide).toHaveBeenCalledTimes(1);
  await discover({ latest: null }, { onOpenStartRide: undefined });
  expect(has('discover-start-ride')).toBe(false);
});

test('loading, of the rides and then of the route', async () => {
  await discover({ latest: null, loading: true });
  expect(text()).toContain('Pobieranie trasy…');
  expect(has('discover-empty')).toBe(false);
  mockDetail.mockReturnValue(new Promise(() => undefined));
  await discover();
  expect(text()).toContain('Pobieranie trasy…');
  expect(has('discover-last-ride')).toBe(true);
});

test.each([
  ['no connection', new NetworkAppError('x', { status: undefined }), 'Brak połączenia z serwerem|Trasa pojawi się, gdy wróci internet.'],
  ['a failure of the server', new NetworkAppError('x', { status: 500 }), 'Nie udało się pobrać trasy|Spróbuj jeszcze raz za chwilę.'],
])('%s while loading the route: the ride stays, and it can be tried again', async (_name, cause, message) => {
  mockDetail.mockRejectedValueOnce(cause);
  await discover();
  expect(text()).toContain(message);
  expect([has('discover-last-ride'), has('discover-map')]).toEqual([true, false]);
  await press('discover-retry');
  expect([has('discover-error'), has('discover-map')]).toEqual([false, true]);
});

test('the rides could not be loaded at all', async () => {
  await discover({ latest: null, error: true, noConnection: true });
  expect(text()).toContain('Brak połączenia z serwerem');
  await press('discover-retry');
  expect(refresh).toHaveBeenCalledTimes(1);
});

test('a ride without a route says so', async () => {
  mockDetail.mockResolvedValue({ route_coords: null });
  await discover();
  expect(has('discover-no-route')).toBe(true);
});

const NEWER = 'Nowsza jazda czeka na wysłanie.';
test('a newer ride waits to be sent: said above the last route; an older one is not', async () => {
  mockWaiting = Date.parse('2026-07-02T09:00:00Z');
  await discover();
  expect(text()).toContain(`Twoja ostatnia trasa|${NEWER}`);
  expect(has('discover-map')).toBe(true);
  for (const other of [Date.parse('2026-06-30T09:00:00Z'), 0, null]) {
    mockWaiting = other;
    await discover();
    expect(text()).not.toContain('czeka');
  }
});

test('the first ride waits to be sent: not "after your first ride"', async () => {
  mockWaiting = 1;
  await discover({ latest: null });
  expect(text()).toContain('Jazda czeka na wysłanie. Jej trasa pojawi się po wysłaniu.');
  expect(text()).not.toContain('po pierwszej jeździe');
});

test('the waiting ride has been sent while the tab is open: the rides are loaded again', async () => {
  mockWaiting = Date.parse('2026-07-02T09:00:00Z');
  await discover({}, { sendingOverdue: true });
  mockWaiting = null;
  await act(async () => tree!.update(<DiscoverAlpine {...props} sendingOverdue={false} />));
  expect(text()).not.toContain(NEWER);
  expect(refresh).toHaveBeenCalledTimes(1);
});

test.each([
  ['no connection', true, new NetworkAppError('x')],
  ['a failure of the server', false, new NetworkAppError('x', { status: 500 })],
])('%s: the ride from the phone is marked, also without its route', async (_name, noConnection, cause) => {
  mockDetail.mockRejectedValue(cause);
  await discover({ offline: true, noConnection });
  expect(text()).toContain('Zapisane dane · ');
  mockDetail.mockResolvedValue({ route_coords: ROUTE });
  await discover({ offline: true, noConnection });
  expect(has('discover-offline')).toBe(true); // above the map; not said twice
  expect(text()).not.toContain('Zapisane dane · ');
  await discover();
  expect(text()).not.toContain('Zapisane dane');
});

test('the route of the previous ride is never shown under the next one', async () => {
  await discover();
  let answer!: (value: unknown) => void;
  mockDetail.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  mockStats = { ...mockStats, latest: { ...RIDE, id: 8 } };
  await act(async () => tree!.update(<DiscoverAlpine {...props} />));
  expect(has('discover-map')).toBe(false);
  await act(async () => answer({ route_coords: ROUTE }));
  expect(has('discover-map')).toBe(true);
});

test('coming back loads the rides again, and the route only when it is missing', async () => {
  await discover();
  expect(refresh).not.toHaveBeenCalled();
  await act(async () => mockFocus());
  expect([refresh.mock.calls.length, mockDetail.mock.calls.length]).toEqual([1, 1]);
  mockDetail.mockResolvedValue({ route_coords: [] });
  await discover();
  await act(async () => mockFocus());
  expect(mockDetail).toHaveBeenCalledTimes(3); // the first ride, the second, and again on coming back
});
