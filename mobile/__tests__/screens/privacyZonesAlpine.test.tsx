/** Privacy zones in Settings: the list of the server, setting one here, deleting after a question. */
import React from 'react';
import { AccessibilityInfo } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('react-native-safe-area-context', () =>
  jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../../src/hooks/useMotionPolicy', () => ({ useMotionPolicy: () => ({ allowSpriteAnim: false }) }));
let mockZones: { id: string; label: string; radius: number }[] | Error;
const mockCreate = jest.fn();
const mockDelete = jest.fn();
jest.mock('../../src/services/api', () => ({
  PrivacyService: {
    getZones: async () => {
      if (mockZones instanceof Error) throw mockZones;
      return mockZones;
    },
    createZone: (zone: unknown) => mockCreate(zone),
    deleteZone: (id: string) => mockDelete(id),
  },
}));
const mockPlace = jest.fn();
jest.mock('../../src/services/placeNow', () => ({ placeNow: () => mockPlace() }));

import { PrivacyZonesAlpine } from '../../src/screens/alpine/PrivacyZonesAlpine';
import { NetworkAppError } from '../../src/services/appError';

const HOME = { id: '3', label: 'Dom', radius: 500 };
let tree: TestRenderer.ReactTestRenderer;
const show = (isRecording = false) =>
  act(async () => {
    tree = TestRenderer.create(<PrivacyZonesAlpine isRecording={isRecording} onBack={() => undefined} />);
  });
const text = () => tree.root.findAllByType('Text' as never).map((n) => [n.props.children].flat().join('')).join('|');
const find = (testID: string) => tree.root.findAllByProps({ testID })[0];
const press = (testID: string) => act(async () => void find(testID)!.props.onPress());
const write = (value: string) => act(async () => void find('zone-name')!.props.onChangeText(value));

beforeEach(() => {
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
  mockZones = [];
  mockCreate.mockReset().mockImplementation(async () => {
    mockZones = [HOME];
  });
  mockDelete.mockReset().mockImplementation(async () => {
    mockZones = [];
  });
  mockPlace.mockReset().mockResolvedValue({ longitude: 1.5, latitude: 2.5 });
});
afterEach(() => {
  act(() => tree.unmount());
  jest.restoreAllMocks();
});

test('sets a zone where the rider is, and then it is on the list', async () => {
  await show();
  expect(text()).toContain('Nie masz jeszcze strefy.');
  await write(' Dom ');
  await act(async () => void tree.root.findAll((n) => n.props.accessibilityLabel === '200 m' && n.props.onPress)[0]!.props.onPress());
  await press('zone-add');
  expect(mockCreate).toHaveBeenCalledWith({ label: 'Dom', radius: 200, longitude: 1.5, latitude: 2.5 });
  expect(find('zone-added')).toBeDefined();
  expect(find('zone-3')!.props.detail).toBe('Promień: 500 m');
  expect(find('zone-name')!.props.value).toBe('');
});

test('without a name nothing is asked of the phone', async () => {
  await show();
  await press('zone-add');
  expect(text()).toContain('Wpisz nazwę strefy.');
  expect(mockPlace).not.toHaveBeenCalled();
});

test.each([
  ['noPermission', 'Zezwól 4VELO na lokalizację'],
  ['off', 'Włącz lokalizację w telefonie.'],
  ['unsure', 'Telefon nie zna teraz dokładnego miejsca.'],
])('no place (%s): says what to do and sets nothing', async (answer, said) => {
  mockPlace.mockResolvedValue(answer);
  await show();
  await write('Dom');
  await press('zone-add');
  expect(text()).toContain(said);
  expect(mockCreate).not.toHaveBeenCalled();
  expect(find('zone-name')!.props.value).toBe('Dom');
});

test('left before the phone found the place: nothing is set', async () => {
  let found: (place: unknown) => void = () => undefined;
  mockPlace.mockReturnValue(new Promise((done) => (found = done)));
  await show();
  await write('Dom');
  await press('zone-add');
  act(() => tree.unmount());
  await act(async () => found({ longitude: 1.5, latitude: 2.5 }));
  expect(mockCreate).not.toHaveBeenCalled();
});

test('deletes only after the question', async () => {
  mockZones = [HOME];
  await show();
  await press('zone-3');
  expect(mockDelete).not.toHaveBeenCalled();
  await press('zone-delete-cancel');
  expect(find('zone-delete-sheet')).toBeUndefined();
  await press('zone-3');
  await press('zone-delete-confirm');
  expect(mockDelete).toHaveBeenCalledWith('3');
  expect(find('zone-3')).toBeUndefined();
});

test('a list that did not come is not "no zones", and can be asked for again', async () => {
  mockZones = new NetworkAppError('x');
  await show();
  expect(find('zones-error')).toBeDefined();
  expect(text()).not.toContain('Nie masz jeszcze strefy.');
  mockZones = [HOME];
  await press('zones-retry');
  expect(find('zone-3')).toBeDefined();
});

test('a refusal is said, and the zone is not', async () => {
  mockCreate.mockReset().mockRejectedValue(new NetworkAppError('x', { status: 400 }));
  await show();
  await write('Dom');
  await press('zone-add');
  expect(find('account-problem-failed')).toBeDefined();
  expect(find('zone-added')).toBeUndefined();
});

test('ten zones are all; none during a ride', async () => {
  mockZones = Array.from({ length: 10 }, (_, i) => ({ ...HOME, id: String(i) }));
  await show();
  expect(find('zones-full')).toBeDefined();
  expect(find('zone-add')).toBeUndefined();
  act(() => tree.unmount());
  await show(true);
  expect(find('zones-during-ride')).toBeDefined();
  expect(find('zone-0')).toBeUndefined();
});
