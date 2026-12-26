/** The sources of the map are written on it, and a finger can open their list (#540). */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { StyleSheet } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate }), useIsFocused: () => true }));
jest.mock('@maplibre/maplibre-react-native', () => ({
  Map: ({ children }: { children: React.ReactNode }) => children,
  Camera: () => null,
  GeoJSONSource: () => null,
  Layer: () => null,
}));
jest.mock('react-native-unistyles', () => ({
  StyleSheet: { create: () => ({}) },
  useUnistyles: () => ({ theme: { colors: {} } }),
}));
jest.mock('../../src/theme/semantic', () => ({
  getSemanticColors: () => ({ action: {}, text: {} }),
}));
jest.mock('../../src/components/product', () => ({ PrimaryButton: () => null, ProductCard: () => null }));
jest.mock('../../src/components/ui/SkeletonBlock', () => ({ SkeletonBlock: () => null }));
const mockPois = jest.fn();
jest.mock('../../src/services/api', () => ({ POIService: { getPOIs: () => mockPois() } }));

// No ride: what a ride does to these maps is in `mapsDuringRide.test.tsx`.
jest.mock('../../src/map/useRideHoldsMaps', () => ({ useRideHoldsMaps: () => false }));
import { RideMapView } from '../../src/components/RideMapView';
import { useI18n } from '../../src/i18n/useI18n';
import { setMapsOn } from '../../src/map/mapsSwitch';
import { ExploreMapScreen } from '../../src/screens/ExploreMapScreen';

beforeEach(() => {
  mockNavigate.mockReset();
  act(() => setMapsOn(true));
});

const ROUTE: [number, number][] = [[1, 1], [1.01, 1.01]];
test.each([
  ['a map alone', <RideMapView key="m" />],
  ['a ride with its route', <RideMapView key="r" userCoordinate={[1, 1]} routeCoordinates={ROUTE} showRouteEnds />],
  ['the map of places', <ExploreMapScreen key="e" />],
])('%s shows who it comes from without a tap, and a tap opens the links', async (_name, screen) => {
  mockPois.mockResolvedValue([{ id: 1, name: 'x', category: 'y', latitude: 1, longitude: 1 }]);
  act(() => useI18n.getState().setLocale('pl'));
  let tree!: TestRenderer.ReactTestRenderer;
  await act(async () => void (tree = TestRenderer.create(screen)));
  const button = tree.root.find((n) => n.props.testID === 'map-sources' && n.props.onPress);
  expect(button.props.accessibilityLabel).toBe('Źródło mapy: OpenMapTiles, OpenStreetMap');
  const label = button.findByType('Text' as never);
  expect(label.props.children).toBe('©\u00a0OpenMapTiles ©\u00a0OpenStreetMap');
  for (const style of [button.props.style, label.props.style].map((x) => StyleSheet.flatten(x)))
    expect([style.display, style.opacity, style.height]).toEqual([undefined, undefined, undefined]);
  expect(StyleSheet.flatten(button.props.style)).toMatchObject({ minWidth: 48, minHeight: 48 });
  act(() => button.props.onPress());
  expect(mockNavigate.mock.calls).toEqual([['MapLicence']]);
});

test('no map in the app is without that element', () => {
  const src = path.resolve(__dirname, '../../src');
  const files = (fs.readdirSync(src, { recursive: true }) as string[]).filter((f) => f.endsWith('.tsx'));
  const maps = files.map((f) => fs.readFileSync(path.join(src, f), 'utf8')).filter((code) => /<Map\s/.test(code));
  expect(maps.length).toBeGreaterThanOrEqual(2);
  for (const code of maps) expect(code).toContain('<MapSourcesButton />');
});
