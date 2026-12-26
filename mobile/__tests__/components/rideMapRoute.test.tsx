/** The drawn line is true to the route. */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({}), useIsFocused: () => true }));
jest.mock('@maplibre/maplibre-react-native', () => {
  const part = ({ children }: { children?: React.ReactNode }) => children ?? null;
  return { Map: part, Camera: () => null, GeoJSONSource: part, Layer: () => null };
});

import { Layer } from '@maplibre/maplibre-react-native';
import { RideMapView } from '../../src/components/RideMapView';
import { setMapsOn } from '../../src/map/mapsSwitch';

// Made-up winding route.
const route = Array.from(
  { length: 3000 },
  (_, i): [number, number] => [21 + i / 10_000, 52 + Math.sin(i / 50) / 1000],
);

test('the map gets every point and moves the line by less than anyone can see', () => {
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => {
    setMapsOn(true);
    tree = TestRenderer.create(<RideMapView routeCoordinates={route} />);
  });
  const source = tree.root.findByProps({ id: 'ride-route' });
  const data = source.props.data as GeoJSON.FeatureCollection<GeoJSON.LineString>;
  expect(data.features[0]!.geometry.coordinates).toEqual(route);
  // 0.375 px is the default of the library: 21 m on a ride of 38 km shown whole.
  expect(source.props.tolerance).toBeLessThanOrEqual(0.05);

  const lines = tree.root.findAllByType(Layer);
  expect(lines).toHaveLength(2);
  for (const line of lines) {
    expect(line.props.style).toMatchObject({ lineJoin: 'round', lineCap: 'round' });
  }
});
