/** What the ride screen asks of the map (#719, P6b), and what the other maps get as before. */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

const mockEase = jest.fn();
jest.mock('../../src/map/useRideHoldsMaps', () => ({ useRideHoldsMaps: () => false }));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: jest.fn() }), useIsFocused: () => true }));
jest.mock('@maplibre/maplibre-react-native', () => {
  const { forwardRef, useImperativeHandle } = jest.requireActual('react');
  const part = ({ children }: { children?: React.ReactNode }) => children ?? null;
  const Camera = forwardRef((_: object, ref: unknown) => {
    useImperativeHandle(ref, () => ({ easeTo: mockEase }));
    return null;
  });
  return { Map: part, Camera, GeoJSONSource: part, Layer: () => null };
});

import { Layer, Map } from '@maplibre/maplibre-react-native';
import { RouteMap } from '../../src/components/ride/alpine/RouteMap';
import { RideMapView, type RideMapViewProps } from '../../src/components/RideMapView';
import { MAP_STYLE_4VELO, MAP_STYLE_4VELO_NIGHT, resolveRideMapStyle } from '../../src/map/mapStyle';
import { setMapsOn } from '../../src/map/mapsSwitch';
import day from '../../assets/map/4velo-ride-v1.json';
import night from '../../assets/map/4velo-ride-night-v1.json';

let tree: TestRenderer.ReactTestRenderer;
const open = (screen: React.ReactElement) =>
  act(() => {
    setMapsOn(true);
    tree = TestRenderer.create(screen);
  });
const update = (props: RideMapViewProps) => act(() => tree.update(<RideMapView {...props} />));
const map = () => tree.root.findByType(Map as never);
const lineColors = () => tree.root.findAllByType(Layer).map((layer) => (layer.props.style as { lineColor: string }).lineColor);
/** The `pointerEvents` of the view right around the map. */
const touch = () => {
  let node = map().parent!;
  while (node.type !== View) node = node.parent!;
  return node.props.pointerEvents;
};
const GESTURES = ['touchZoom', 'dragPan', 'doubleTapZoom', 'doubleTapHoldZoom'];

afterEach(() => {
  act(() => tree.unmount());
  mockEase.mockClear();
});

test('without gestures the map takes no touch', () => {
  open(<RideMapView gestures={false} />);
  for (const gesture of GESTURES) expect(map().props[gesture]).toBe(false);
  expect(touch()).toBe('none');
  expect(StyleSheet.flatten(map().props.style)).toMatchObject({ position: 'absolute' });
});

test('segments are drawn apart, and one of a single point not at all', () => {
  const segments: [number, number][][] = [[[1, 1], [1.001, 1]], [[1.01, 1]], [[1.02, 1], [1.021, 1]]];
  open(<RideMapView routeSegments={segments} />);
  const data = () => tree.root.findByProps({ id: 'ride-route' }).props.data as GeoJSON.FeatureCollection<GeoJSON.LineString>;
  expect(data().features.map((feature) => feature.geometry.coordinates)).toEqual([segments[0], segments[2]]);
  update({ routeSegments: [segments[1]!] });
  expect(tree.root.findAllByProps({ id: 'ride-route' })).toHaveLength(0);
});

test('the same position and zoom do not move the camera again', () => {
  const position: [number, number] = [1, 1];
  open(<RideMapView userCoordinate={position} zoomLevel={16} />);
  update({ userCoordinate: position, zoomLevel: 16, routeSegments: [] });
  expect(mockEase).toHaveBeenCalledTimes(1);
});

test('by night the map has the night style and line, and back', () => {
  const route: [number, number][] = [[1, 1], [1.001, 1]];
  open(<RideMapView routeCoordinates={route} night />);
  expect(map().props.mapStyle).toBe(MAP_STYLE_4VELO_NIGHT);
  expect(lineColors()).toEqual(['#14181B', '#FFE0A6']);
  update({ routeCoordinates: route });
  expect(map().props.mapStyle).toBe(MAP_STYLE_4VELO);
  expect(lineColors()).toEqual(['#FBF3E2', '#1F4E5F']);
});

test('the map of a saved ride stays as it was: gestures, day style, one whole line', () => {
  const route: [number, number][] = [[1, 1], [1.01, 1.01], [1.02, 1]];
  open(<RouteMap route={route} height={280} testID="map" />);
  for (const gesture of GESTURES) expect(map().props[gesture]).toBe(true);
  expect(touch()).toBe('auto');
  expect(map().props.mapStyle).toBe(MAP_STYLE_4VELO);
  const data = tree.root.findByProps({ id: 'ride-route' }).props.data as GeoJSON.FeatureCollection<GeoJSON.LineString>;
  expect(data.features.map((feature) => feature.geometry.coordinates)).toEqual([route]);
});

test('the night style differs from the day one in colours only, and a configured style wins', () => {
  type Style = { sources: object; sprite: string; glyphs: string; layers: { paint?: object }[] };
  const shape = ({ sources, sprite, glyphs, layers }: Style) => ({
    sources,
    sprite,
    glyphs,
    layers: layers.map(({ paint: _paint, ...layer }) => layer),
  });
  expect(shape(night)).toEqual(shape(day));

  expect(resolveRideMapStyle()).toBe(MAP_STYLE_4VELO);
  process.env.EXPO_PUBLIC_MAP_STYLE_URL = 'https://example.invalid/style.json';
  expect(resolveRideMapStyle(true)).toBe('https://example.invalid/style.json');
  delete process.env.EXPO_PUBLIC_MAP_STYLE_URL;
});
