/** While a ride is open or not known, the maps outside the ride screens are not mounted (#719). */
import React from 'react';
import { AppState } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({}), useIsFocused: () => true }));
const mockLibre = jest.fn();
jest.mock('@maplibre/maplibre-react-native', () => {
  const part = (name: string) => (props: { children?: React.ReactNode }) => {
    mockLibre(name);
    return props.children ?? null;
  };
  return { Map: part('Map'), Camera: part('Camera'), GeoJSONSource: part('GeoJSONSource'), Layer: part('Layer') };
});
jest.mock('react-native-unistyles', () => ({
  StyleSheet: { create: () => ({}) },
  useUnistyles: () => ({ theme: { colors: {} } }),
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('../../src/theme/semantic', () => ({
  getSemanticColors: () => ({ action: {}, text: {}, canvas: {}, surface: {}, border: {}, status: {} }),
}));
jest.mock('../../src/components/product', () => ({
  PrimaryButton: () => null,
  ProductCard: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('../../src/components/product/ProductCard', () => ({
  ProductCard: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('../../src/components/product/Metric', () => ({ Metric: () => null }));
jest.mock('../../src/components/product/PrimaryButton', () => ({ PrimaryButton: () => null }));
jest.mock('../../src/components/ui/SkeletonBlock', () => ({ SkeletonBlock: () => null }));
jest.mock('../../src/components/ui/EmptyState', () => ({ EmptyState: () => null }));
jest.mock('../../src/components/ui/EdgeStateBanner', () => ({ EdgeStateBanner: () => null }));
jest.mock('../../src/services/OfflineCacheService', () => ({ OfflineCacheService: { currentOwner: () => ({ owner: 1, epoch: 0 }), historyAfter: async () => null } }));
jest.mock('../../src/services/api', () => ({
  POIService: { getPOIs: async () => [{ id: 1, name: 'Place', category: 'y', latitude: 1, longitude: 1 }] },
  ActivityService: {
    getDetail: async () => ({ id: 7, type: 'BIKE', distance: 1000, duration: 600, route_coords: [[1, 1], [1.01, 1.01]] }),
  },
}));

import { RideMapView } from '../../src/components/RideMapView';
import { RouteMap } from '../../src/components/ride/alpine/RouteMap';
import { useI18n } from '../../src/i18n/useI18n';
import { setMapsOn } from '../../src/map/mapsSwitch';
import { ActivityDetailScreen } from '../../src/screens/ActivityDetailScreen';
import { ExploreMapScreen } from '../../src/screens/ExploreMapScreen';
import { __setGpsStorageForTests } from '../../src/services/gpsEncryptedStorage';
import { GPS_STORAGE_KEYS } from '../../src/services/gpsSyncStorage';
import { asRideAction } from '../../src/services/rideActions';

const ROUTE: [number, number][] = [[1, 1], [1.01, 1.01], [1.02, 1]]; // made up

/** What the store says about the ride; `unreadable`: it cannot be read. */
let ride: 'none' | 'active' | 'paused' | 'unreadable' = 'none';
const store = {
  getString: (key: string) => {
    if (ride === 'unreadable') throw new Error('unreadable');
    if (key !== GPS_STORAGE_KEYS.TRACKING_STATE || ride === 'none') return undefined;
    return JSON.stringify({ activityId: 5, isTracking: ride === 'active', isPaused: ride === 'paused' });
  },
  set: () => undefined,
  delete: () => false,
  contains: () => false,
};

/** Discover and the ride details of both presentations; `RouteMap` serves the two Alpine ones. */
const PLACES = [
  ['RouteMap', <RouteMap key="r" route={ROUTE} height={280} testID="map" />, true],
  ['ActivityDetailScreen', <ActivityDetailScreen key="a" activityId={7} />, true],
  ['ExploreMapScreen', <ExploreMapScreen key="e" />, false],
] as const;

let tree: TestRenderer.ReactTestRenderer;
const open = (screen: React.ReactElement) => act(async () => void (tree = TestRenderer.create(screen)));
const texts = () => tree.root.findAllByType('Text' as never).map((n) => [n.props.children].flat().join(''));
const line = () => tree.root.findAllByProps({ testID: 'route-line' }).length > 0;
/** A START or STOP: the store changes while the action runs. */
const rideBecomes = (next: typeof ride) => act(async () => asRideAction(async () => void (ride = next)));
const AFTER = 'Mapa wróci po zakończeniu jazdy.';

beforeEach(() => {
  ride = 'none';
  AppState.currentState = 'active';
  __setGpsStorageForTests(store as never);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  act(() => {
    useI18n.getState().setLocale('pl');
    setMapsOn(true);
  });
  mockLibre.mockClear();
});
afterEach(() => {
  act(() => tree?.unmount());
  __setGpsStorageForTests(null);
  jest.restoreAllMocks();
});

describe.each(PLACES)('%s', (_name, screen, hasLine) => {
  test.each(['active', 'paused', 'unreadable'] as const)('ride %s: no map, and when it comes back', async (state) => {
    ride = state;
    await open(screen);
    expect(mockLibre).not.toHaveBeenCalled();
    expect(texts()).toContain(AFTER);
    expect(line()).toBe(hasLine);
  });

  test('START takes the open map away, the pause keeps it away, STOP brings it back', async () => {
    await open(screen);
    expect(mockLibre).toHaveBeenCalledWith('Map');
    expect(texts()).not.toContain(AFTER);

    mockLibre.mockClear();
    await rideBecomes('active');
    await rideBecomes('paused');
    expect(texts()).toContain(AFTER);
    expect(mockLibre).not.toHaveBeenCalled();

    await rideBecomes('none');
    expect(mockLibre).toHaveBeenCalledWith('Map');
    expect(texts()).not.toContain(AFTER);
  });

  test('with the maps off nothing is promised for after the ride', async () => {
    ride = 'active';
    act(() => setMapsOn(false));
    await open(screen);
    expect(mockLibre).not.toHaveBeenCalled();
    expect(texts()).not.toContain(AFTER);
  });
});

test('no map while a START or STOP is being done, whatever the store says', async () => {
  await open(<RouteMap route={ROUTE} height={280} testID="map" />);
  let end!: () => void;
  let action!: Promise<void>;
  await act(async () => {
    action = asRideAction(() => new Promise<void>((resolve) => (end = resolve)));
  });
  expect(texts()).toContain(AFTER);
  await act(async () => {
    end();
    await action;
  });
  expect(texts()).not.toContain(AFTER);
});

test('the map of the ride screen itself stays', async () => {
  ride = 'active';
  await open(<RideMapView routeCoordinates={ROUTE} />);
  expect(mockLibre).toHaveBeenCalledWith('Map');
});

test('the same in English', async () => {
  ride = 'paused';
  act(() => useI18n.getState().setLocale('en'));
  await open(<RouteMap route={ROUTE} height={280} testID="map" />);
  expect(texts()).toContain('The map will be back after the ride ends.');
});
