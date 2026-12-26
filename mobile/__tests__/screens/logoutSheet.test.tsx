/** "Wyloguj" in Settings asks first, and warns when rides are still on the phone only. */
import React from 'react';
import { Modal, ScrollView, StyleSheet } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('react-native-safe-area-context', () =>
  jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../../src/hooks/useMotionPolicy', () => ({ useMotionPolicy: () => ({ allowSpriteAnim: false }) }));
const mockCount = jest.fn<number | null, [number]>();
const mockOpenRide = jest.fn<number | null, []>();
jest.mock('../../src/services/GpsSyncManager', () => ({
  countRidesWaitingToBeSent: (owner: number) => mockCount(owner),
  getOpenRideId: () => mockOpenRide(),
  isRideTrackingActive: () => false,
}));

import { useI18n } from '../../src/i18n/useI18n';
import { SettingsAlpine } from '../../src/screens/alpine/SettingsAlpine';
import { setActiveGpsOwner } from '../../src/services/gpsOwner';

const noop = () => undefined;
const onLogout = jest.fn();
const onSendUnsent = jest.fn();
let tree: TestRenderer.ReactTestRenderer;

const found = (testID: string) => tree.root.findAllByProps({ testID });
const button = (testID: string) => found(testID).find((n) => n.props.onPress)!;
const press = (testID: string) => act(async () => void button(testID).props.onPress());
const words = (testID: string) =>
  found(testID)[0]!.findAllByType('Text' as never).map((n) => [n.props.children].flat().join(''));
const isOpen = () => found('logout-sheet').length > 0;

const OPEN_RIDE = [
  'Masz niezakończoną jazdę',
  'Po wylogowaniu trasa nie będzie się zapisywać. Najpierw zakończ jazdę, a potem się wyloguj.',
  'Anuluj',
  'Wyloguj mimo to',
];
const PLAIN = ['Wylogować się?', 'Żeby wrócić, trzeba będzie zalogować się ponownie.', 'Anuluj', 'Wyloguj'];

beforeEach(async () => {
  jest.clearAllMocks();
  mockCount.mockReset().mockReturnValue(0);
  mockOpenRide.mockReset().mockReturnValue(null);
  setActiveGpsOwner(1);
  act(() => useI18n.getState().setLocale('pl'));
  await act(async () => {
    tree = TestRenderer.create(
      <SettingsAlpine username="rider" onBack={noop} onOpenHistory={noop} onOpenGps={noop} onSendUnsent={onSendUnsent} onOpenFontLicences={noop} onOpenMapLicence={noop} onOpenLicences={noop} onLogout={onLogout} />,
    );
  });
});
afterEach(() => {
  act(() => tree.unmount());
  setActiveGpsOwner(null);
  act(() => useI18n.getState().setLocale('pl'));
});

test('nothing waits: the plain question, and only its answer signs out', async () => {
  expect(isOpen()).toBe(false);
  expect(mockCount).not.toHaveBeenCalled();
  await press('profile-logout-button');
  expect(words('logout-sheet')).toEqual(PLAIN);
  expect(onLogout).not.toHaveBeenCalled();
  await press('logout-confirm');
  expect(onLogout).toHaveBeenCalledTimes(1);
  expect(isOpen()).toBe(false);
});

test('unsent rides of the signed-in account: their number, read each time the window is opened', async () => {
  mockCount.mockReturnValue(2);
  await press('profile-logout-button');
  expect(mockCount).toHaveBeenCalledWith(1);
  expect(words('logout-sheet')).toEqual([
    'Masz niewysłane jazdy',
    'Czekają na wysłanie: 2. Najpierw je wyślij, a potem się wyloguj.',
    'Anuluj',
    'Wyloguj mimo to',
  ]);
  await press('logout-cancel');
  mockCount.mockReturnValue(1);
  await press('profile-logout-button');
  expect(words('logout-sheet')[1]).toBe('Czekają na wysłanie: 1. Najpierw je wyślij, a potem się wyloguj.');
  await press('logout-confirm');
  expect(onLogout).toHaveBeenCalledTimes(1);
});

// A negative number: a ride started without coverage, numbered only on the phone.
test.each([[9, 0], [9, 2], [-1_700_000_000, 0]])(
  'a ride that was not ended (%i), with %i unsent: only the window about it',
  async (id, unsent) => {
    mockOpenRide.mockReturnValue(id);
    mockCount.mockReturnValue(unsent);
    await press('profile-logout-button');
    expect(words('logout-sheet')).toEqual(OPEN_RIDE);
    await press('logout-cancel');
    expect(isOpen()).toBe(false);
    expect(onLogout).not.toHaveBeenCalled();

    // Ended in the meantime: the window is read again.
    mockOpenRide.mockReturnValue(null);
    await press('profile-logout-button');
    expect(words('logout-sheet')[0]).toBe(unsent ? 'Masz niewysłane jazdy' : 'Wylogować się?');
    await press('logout-cancel');

    mockOpenRide.mockReturnValue(id);
    await press('profile-logout-button');
    await press('logout-confirm');
    expect(onLogout).toHaveBeenCalledTimes(1);
  },
);

test('in English', async () => {
  act(() => useI18n.getState().setLocale('en'));
  await press('profile-logout-button');
  expect(words('logout-sheet')).toEqual(['Log out?', 'To come back, you will have to sign in again.', 'Cancel', 'Log out']);
  await press('logout-cancel');
  mockCount.mockReturnValue(2);
  await press('profile-logout-button');
  expect(words('logout-sheet')).toEqual([
    'You have unsent rides',
    'Waiting to be sent: 2. Send them first, then log out.',
    'Cancel',
    'Log out anyway',
  ]);
  await press('logout-cancel');
  mockOpenRide.mockReturnValue(9);
  await press('profile-logout-button');
  expect(words('logout-sheet')).toEqual([
    'You have an unfinished ride',
    'After you log out, your route will not be recorded. End the ride first, then log out.',
    'Cancel',
    'Log out anyway',
  ]);
});

test.each([
  ['"Anuluj"', () => button('logout-cancel').props.onPress()],
  ['the back button of Android', () => tree.root.findByType(Modal).props.onRequestClose()],
  ['a touch beside the window', () => button('logout-sheet-veil').props.onPress()],
])('%s closes the window and changes nothing', async (_name, answer) => {
  mockCount.mockReturnValue(2);
  await press('profile-logout-button');
  await act(async () => void answer());
  expect(isOpen()).toBe(false);
  expect(onLogout).not.toHaveBeenCalled();
  expect(onSendUnsent).not.toHaveBeenCalled();
});

test('a double touch signs out once, and "Wyloguj" right after "Anuluj" does not count', async () => {
  await press('profile-logout-button');
  await act(async () => {
    const { onPress } = button('logout-confirm').props;
    onPress();
    onPress();
  });
  expect(onLogout).toHaveBeenCalledTimes(1);

  await press('profile-logout-button');
  await act(async () => {
    const [cancel, confirm] = [button('logout-cancel').props.onPress, button('logout-confirm').props.onPress];
    cancel();
    confirm();
  });
  expect(onLogout).toHaveBeenCalledTimes(1);
  expect(isOpen()).toBe(false);
});

test.each([
  ['throws at the open ride', () => mockOpenRide.mockImplementation(() => { throw new Error('unreadable'); })],
  ['throws at the number', () => mockCount.mockImplementation(() => { throw new Error('unreadable'); })],
  ['is not open yet', () => mockCount.mockReturnValue(null)],
])('the store of rides %s: the plain question, signing out still works', async (_name, fail) => {
  fail();
  await press('profile-logout-button');
  expect(words('logout-sheet')).toEqual(PLAIN);
  await press('logout-confirm');
  expect(onLogout).toHaveBeenCalledTimes(1);
});

test('screen reader and enlarged text: a header, named buttons, and only the text scrolls', async () => {
  mockCount.mockReturnValue(2);
  await press('profile-logout-button');
  // For the screen reader the screen behind the window is not there.
  const sheet = found('logout-sheet').find((n) => n.props.accessibilityViewIsModal)!;
  expect(button('logout-sheet-veil').props.accessible).toBe(false);
  expect(sheet.findAllByProps({ accessibilityRole: 'header' })[0]!.props.children).toBe('Masz niewysłane jazdy');
  for (const [id, label] of [['logout-cancel', 'Anuluj'], ['logout-confirm', 'Wyloguj mimo to']] as const) {
    const [shown] = tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
    expect([shown!.props.accessibilityRole, shown!.props.accessibilityLabel]).toEqual(['button', label]);
  }
  // At 150 % on a narrow phone the window may not grow past the screen: the text scrolls instead.
  expect(StyleSheet.flatten(sheet.props.style)).toMatchObject({ maxHeight: '92%' });
  const scroll = sheet.findByType(ScrollView);
  expect(StyleSheet.flatten(scroll.props.style)).toMatchObject({ flexShrink: 1 });
  expect(scroll.findAllByProps({ testID: 'logout-confirm' })).toEqual([]);
});
