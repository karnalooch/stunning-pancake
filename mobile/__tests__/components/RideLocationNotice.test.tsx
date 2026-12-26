/** The ride does not record because of a phone setting: what it says, where it leads, when it goes (#911). */
import React from 'react';
import { AppState } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

const mockPhone = { off: true, approximate: true, refused: true };
jest.mock('../../src/services/locationPermission', () => ({
  isLocationSwitchedOff: async () => mockPhone.off,
  isLocationApproximate: async () => mockPhone.approximate,
}));
const mockOpen = jest.fn(async (_page: string) => true);
jest.mock('../../src/services/phoneRideChecks', () => ({
  checkLocationNotRefused: async () => (mockPhone.refused ? 'bad' : 'ok'),
  openAppSettings: () => mockOpen('app'),
  openLocationSettings: () => mockOpen('location'),
}));
jest.mock('../../src/theme/useAlpineFonts', () => ({ useAlpineFonts: () => undefined }));

import { RideLocationNotice, useRideLocationProblem, type RideLocationProblem } from '../../src/components/ride/alpine/RideLocationNotice';

/** As the ride screen holds it. */
function Shown({ problem }: { problem: RideLocationProblem }) {
  const unsolved = useRideLocationProblem(problem);
  return unsolved ? <RideLocationNotice problem={unsolved} /> : null;
}

test.each([
  ['services', 'off', 'location', 'Lokalizacja w telefonie jest wyłączona', 'włącz lokalizację'],
  ['permission', 'refused', 'app', 'Telefon nie zapisze całej jazdy', 'zgodę na lokalizację'],
  ['precise', 'approximate', 'app', 'Dokładna lokalizacja jest wyłączona', 'zgodę na lokalizację'],
] as const)('%s: the way to the setting; gone once the rider is back with it changed', async (problem, setting, page, title, where) => {
  let change!: (state: 'active' | 'background') => void;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    change = listener as typeof change;
    return { remove: () => undefined } as never;
  });
  let tree!: TestRenderer.ReactTestRenderer;
  await act(async () => void (tree = TestRenderer.create(<Shown problem={problem} />)));
  const text = () => JSON.stringify(tree.toJSON());
  const open = () =>
    act(async () => tree.root.findAllByProps({ testID: `ride-location-${problem}-open` })[0]!.props.onPress());
  expect(text()).toContain(title);
  await open();
  expect(mockOpen).toHaveBeenLastCalledWith(page);
  expect(text()).not.toContain('Nie udało się otworzyć ustawień');

  mockOpen.mockResolvedValueOnce(false);
  await open();
  expect(text()).toContain(where);

  await act(async () => change('active'));
  expect(text()).toContain(title);
  mockPhone[setting] = false;
  await act(async () => change('background'));
  expect(text()).toContain(title);
  await act(async () => change('active'));
  expect(tree.toJSON()).toBeNull();
  act(() => tree.unmount());
});
