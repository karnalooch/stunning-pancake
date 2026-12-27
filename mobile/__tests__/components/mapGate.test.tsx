/** With the maps off MapLibre is not mounted anywhere, so nothing is asked of the provider (#719). */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { AccessibilityInfo, AppState } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

let mockFocused = true;
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
  useIsFocused: () => mockFocused,
}));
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
jest.mock('../../src/theme/semantic', () => ({ getSemanticColors: () => ({ action: {}, text: {} }) }));
jest.mock('../../src/components/product', () => ({
  PrimaryButton: () => null,
  ProductCard: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('../../src/components/ui/SkeletonBlock', () => ({ SkeletonBlock: () => null }));
jest.mock('../../src/services/api', () => ({
  POIService: { getPOIs: async () => [{ id: 1, name: 'Place', category: 'y', latitude: 1, longitude: 1 }] },
}));

// No ride: what a ride does to these maps is in `mapsDuringRide.test.tsx`.
jest.mock('../../src/map/useRideHoldsMaps', () => ({ useRideHoldsMaps: () => false }));
import { RouteMap } from '../../src/components/ride/alpine/RouteMap';
import { RideMapView } from '../../src/components/RideMapView';
import { useI18n } from '../../src/i18n/useI18n';
import { setMapsOn } from '../../src/map/mapsSwitch';
import { ExploreMapScreen } from '../../src/screens/ExploreMapScreen';

const ROUTE: [number, number][] = [[1, 1], [1.01, 1.01], [1.02, 1]]; // made up
const PLACES = [
  ['RideMapView', <RideMapView key="m" userCoordinate={[1, 1]} routeCoordinates={ROUTE} />, 'Mapy są wyłączone'],
  [
    'RouteMap',
    <RouteMap key="r" route={ROUTE} height={280} testID="map" showEnds />,
    'Mapy są wyłączone. Po włączeniu dostawca map OpenFreeMap zobaczy adres IP telefonu i oglądany obszar.',
  ],
  ['ExploreMapScreen', <ExploreMapScreen key="e" />, 'Mapy są wyłączone'],
] as const;

let tree: TestRenderer.ReactTestRenderer;
const open = (screen: React.ReactElement) => act(async () => void (tree = TestRenderer.create(screen)));
/** The servers named in a file. */
const hosts = (code: string) => new Set([...code.matchAll(/https?:\/\/([^/"'\s]+)/g)].map(([, host]) => host));
const texts = () => tree.root.findAllByType('Text' as never).map((n) => [n.props.children].flat().join(''));
const button = () => tree.root.findAll((n) => n.props.testID === 'maps-turn-on' && n.props.onPress)[0];

let changeState: (() => void)[] = [];
const appState = (state: string) =>
  act(async () => {
    AppState.currentState = state as never;
    changeState.forEach((changed) => changed());
  });
const network = jest.fn();
const { fetch: realFetch, XMLHttpRequest: RealRequest } = global;

beforeEach(() => {
  mockFocused = true;
  mockLibre.mockClear();
  network.mockClear();
  global.fetch = network as never;
  global.XMLHttpRequest = network as never;
  changeState = [];
  AppState.currentState = 'active';
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_type: string, changed: () => void) => {
    changeState.push(changed);
    return { remove: () => void (changeState = changeState.filter((one) => one !== changed)) };
  }) as never);
  act(() => {
    useI18n.getState().setLocale('pl');
    setMapsOn(false);
  });
});
afterEach(() => {
  act(() => tree?.unmount());
  global.fetch = realFetch;
  global.XMLHttpRequest = RealRequest;
  jest.restoreAllMocks();
});

test.each(PLACES)('%s: off, the reason and the button; one tap brings the map, and off again removes it', async (_name, screen, reason) => {
  await open(screen);
  expect(mockLibre).not.toHaveBeenCalled();
  expect(texts()).toContain(reason);
  // The button stands after the whole text, also when the text is large.
  expect(texts().indexOf('Włącz mapy')).toBeGreaterThan(texts().indexOf(reason));

  await act(async () => button()!.props.onPress({ nativeEvent: {} }));
  expect(mockLibre).toHaveBeenCalledWith('Map');
  expect(button()).toBeUndefined();
  expect(texts()).not.toContain(reason);

  mockLibre.mockClear();
  act(() => setMapsOn(false));
  expect(mockLibre).not.toHaveBeenCalled();
  expect(button()).toBeDefined();
  expect(network).not.toHaveBeenCalled();
});

test.each([
  ['pl', 'Mapy są włączone'],
  ['en', 'Maps are on'],
] as const)('the screen reader hears that the maps are on (%s), the button with the focus is gone', async (locale, said) => {
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
  // The mock of React Native keeps the calls of the test before.
  announce.mockClear();
  act(() => useI18n.getState().setLocale(locale));
  await open(<RouteMap route={ROUTE} height={280} testID="map" />);
  expect(announce).not.toHaveBeenCalled();
  await act(async () => button()!.props.onPress({ nativeEvent: {} }));
  expect(announce.mock.calls).toEqual([[said]]);
});

test.each(PLACES)('%s: on, but only on the shown screen and with the app in front', async (_name, screen) => {
  act(() => setMapsOn(true));
  mockFocused = false;
  await open(screen);
  expect(mockLibre).not.toHaveBeenCalled();
  act(() => tree.unmount());

  mockFocused = true;
  await open(screen);
  const shown = () => tree.root.findAll((n) => n.props.id === 'ride-route' || n.props.id === 'explore-pois').length > 0;
  expect(shown()).toBe(true);
  await appState('background');
  expect(shown()).toBe(false);
  expect(button()).toBeUndefined();
  await appState('active');
  expect(shown()).toBe(true);
});

test('the places with the maps off keep what does not come from the provider', async () => {
  await open(<ExploreMapScreen />);
  expect(texts()).toContain('Place');
  act(() => tree.unmount());
  await open(<RouteMap route={ROUTE} height={280} testID="map" />);
  expect(tree.root.findAllByProps({ testID: 'route-line' }).length).toBeGreaterThan(0);
});

test('only these two files draw with MapLibre, each inside the gate, and only the style knows the provider', () => {
  const root = path.resolve(__dirname, '../../src');
  const files = (fs.readdirSync(root, { recursive: true }) as string[])
    .filter((name) => /\.[jt]sx?$/.test(name))
    .map((name) => ({ name: name.split(path.sep).join('/'), code: fs.readFileSync(path.join(root, name), 'utf8') }));
  const using = files.filter(({ code }) => /['"]@maplibre\//.test(code));
  // The tile cache draws nothing: the switch only clears it when the maps are turned off.
  expect(using.map(({ name }) => name).sort()).toEqual([
    'components/RideMapView.tsx',
    'map/tileCache.ts',
    'screens/ExploreMapScreen.tsx',
  ]);
  expect(using.find(({ name }) => name === 'map/tileCache.ts')!.code).not.toContain('<Map');
  for (const { code } of using.filter(({ name }) => name !== 'map/tileCache.ts')) {
    expect(code.match(/<Map\b/g)).toHaveLength(1);
    expect(code).toContain('<MapGate');
  }
  expect(files.filter(({ code }) => hosts(code).has('tiles.openfreemap.org')).map(({ name }) => name)).toEqual(['map/mapStyle.ts']);
});

/**
 * MapLibre has one file for `import` and another for `require`. The app imports it, so a `require` loads
 * the second one, registers the native views again and ends the app: a white screen in the middle of a ride (#950).
 */
test('nothing loads MapLibre with require', () => {
  const root = path.resolve(__dirname, '../../src');
  const requiring = (fs.readdirSync(root, { recursive: true }) as string[])
    .filter((name) => /\.[jt]sx?$/.test(name))
    .filter((name) => /\brequire\(\s*['"`]@maplibre\//.test(fs.readFileSync(path.join(root, name), 'utf8')));
  expect(requiring).toEqual([]);
});

/** The reason names OpenFreeMap, so the style of the app must not ask anybody else. */
test('every address in the style belongs to the named provider', () => {
  for (const file of ['4velo-ride-v1.json', '4velo-ride-night-v1.json']) {
    const style = fs.readFileSync(path.resolve(__dirname, '../../assets/map', file), 'utf8');
    expect([...hosts(style)]).toEqual(['tiles.openfreemap.org']);
  }
});
