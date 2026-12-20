/** The source of the map stays reachable, with a target a finger can hit (#540). */
import React from 'react';
import { Linking, StyleSheet } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

const mockShow = jest.fn();
jest.mock('@maplibre/maplibre-react-native', () => {
  const { useImperativeHandle } = jest.requireActual('react');
  return {
    Map: ({ ref, children }: { ref: React.Ref<unknown>; children: React.ReactNode }) => {
      useImperativeHandle(ref, () => ({ showAttribution: () => mockShow() }));
      return children;
    },
    Camera: () => null,
    GeoJSONSource: () => null,
    Layer: () => null,
  };
});

import { RideMapView } from '../../src/components/RideMapView';

async function press() {
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => {
    tree = TestRenderer.create(<RideMapView />);
  });
  const button = tree.root.find((n) => n.props.testID === 'map-sources' && n.props.onPress);
  await act(async () => void button.props.onPress());
  return button;
}

beforeEach(() => mockShow.mockReset().mockResolvedValue(undefined));

test('opens the list of sources of the map', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  const button = await press();
  expect(mockShow).toHaveBeenCalledTimes(1);
  expect(open).not.toHaveBeenCalled();
  expect(button.props.accessibilityLabel).toBeTruthy();
  expect(StyleSheet.flatten(button.props.style)).toMatchObject({ minWidth: 48, minHeight: 48 });
});

test('when the map cannot show it, the copyright page opens', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  mockShow.mockRejectedValue(new Error('x'));
  await press();
  expect(open).toHaveBeenCalledWith('https://www.openstreetmap.org/copyright');
});
