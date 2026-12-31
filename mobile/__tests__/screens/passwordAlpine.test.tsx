/** Changing the password in Settings, and setting a new one with a code before signing in. */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('react-native-safe-area-context', () =>
  jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../../src/hooks/useMotionPolicy', () => ({ useMotionPolicy: () => ({ allowSpriteAnim: false }) }));
const mockChange = jest.fn();
jest.mock('../../src/services/passwordChange', () => ({ changePassword: (...args: unknown[]) => mockChange(...args) }));
const mockRequest = jest.fn();
const mockConfirm = jest.fn();
jest.mock('../../src/services/accountApi', () => ({
  AccountService: {
    requestPasswordReset: (...args: unknown[]) => mockRequest(...args),
    confirmPasswordReset: (...args: unknown[]) => mockConfirm(...args),
  },
}));

import { ResetPasswordAlpine } from '../../src/presentation/entry/ResetPasswordAlpine';
import { ChangePasswordAlpine } from '../../src/screens/alpine/ChangePasswordAlpine';
import { NetworkAppError } from '../../src/services/appError';

let tree: TestRenderer.ReactTestRenderer;
const show = (element: React.ReactElement) =>
  act(async () => {
    tree = TestRenderer.create(element);
  });
const text = () => tree.root.findAllByType('Text' as never).map((n) => [n.props.children].flat().join('')).join('|');
const find = (testID: string) => tree.root.findAllByProps({ testID })[0];
const press = (testID: string) => act(async () => void find(testID)!.props.onPress());
const write = async (values: Record<string, string>) => {
  for (const [testID, value] of Object.entries(values)) await act(async () => void find(testID)!.props.onChangeText(value));
};
const NEW = { 'new-password': 'new-secret', 'repeat-password': 'new-secret' };

beforeEach(() => jest.clearAllMocks());
afterEach(() => {
  act(() => tree.unmount());
  delete process.env.EXPO_PUBLIC_SUPPORT_EMAIL;
});

describe('change', () => {
  const back = jest.fn();
  const open = (isRecording = false) =>
    show(<ChangePasswordAlpine username="rider" isRecording={isRecording} onBack={back} />);

  test.each([
    ['changed', 'możesz dalej korzystać'],
    ['signInAgain', 'Aplikacja poprosi o zalogowanie'],
  ])('%s: says what comes next', async (result, said) => {
    mockChange.mockResolvedValue(result);
    await open();
    await write({ 'present-password': 'old', ...NEW });
    await press('password-save');
    expect(mockChange).toHaveBeenCalledWith('rider', 'old', 'new-secret');
    expect(text()).toContain(said);
    await press('password-close');
    expect(back).toHaveBeenCalled();
  });

  test.each([
    [{ ...NEW }, 'Wpisz obecne hasło.'],
    [{ 'present-password': 'old', 'new-password': 'short', 'repeat-password': 'short' }, 'To hasło jest za słabe'],
    [{ 'present-password': 'old', 'new-password': 'new-secret', 'repeat-password': 'other' }, 'Hasła nie są zgodne'],
  ])('mistakes are shown without asking the server: %#', async (values, said) => {
    await open();
    await write(values);
    await press('password-save');
    expect(text()).toContain(said);
    expect(mockChange).not.toHaveBeenCalled();
  });

  test.each([
    ['refused', 'To nie jest obecne hasło.'],
    ['weak', 'To hasło jest za słabe'],
  ])('the server says: %s', async (answer, said) => {
    mockChange.mockResolvedValue(answer);
    await open();
    await write({ 'present-password': 'old', ...NEW });
    await press('password-save');
    expect(text()).toContain(said);
    expect(find('new-password')!.props.value).toBe('new-secret');
  });

  test.each([
    [undefined, 'Nie wiemy, czy hasło się zmieniło'],
    [429, 'Za dużo prób'],
    [500, 'Nie udało się'],
  ])('error with the status %s', async (status, said) => {
    mockChange.mockRejectedValue(new NetworkAppError('x', { status }));
    await open();
    await write({ 'present-password': 'old', ...NEW });
    await press('password-save');
    expect(text()).toContain(said);
    expect(find('password-save')!.props.busy).toBe(false);
  });

  test('not during a ride', async () => {
    await open(true);
    expect(find('password-during-ride')).toBeDefined();
    expect(find('password-save')).toBeUndefined();
  });

  test('passwords are hidden until shown', async () => {
    await open();
    const hidden = () => ['present-password', 'new-password', 'repeat-password'].map((id) => find(id)!.props.secureTextEntry ?? !find(id)!.props.visible);
    expect(hidden()).toEqual([true, true, true]);
    await act(async () => void tree.root.findAll((n) => n.props.accessibilityLabel === 'Pokaż hasło' && n.props.onPress)[0]!.props.onPress());
    expect(hidden()).toEqual([false, false, false]);
  });
});

describe('reset', () => {
  const back = jest.fn();
  const open = () => show(<ResetPasswordAlpine initialEmail="rider@example.com" onBack={back} />);

  test('a code, a new password and back to signing in', async () => {
    mockRequest.mockResolvedValue(true);
    mockConfirm.mockResolvedValueOnce('refused').mockResolvedValueOnce('done');
    await open();
    await press('reset-submit');
    expect(mockRequest).toHaveBeenCalledWith('rider@example.com');
    expect(find('reset-sent')).toBeDefined();
    await write({ 'reset-code': ' abc ', ...NEW });
    await press('reset-submit');
    expect(text()).toContain('Ten kod jest błędny albo wygasł');
    await press('reset-submit');
    expect(mockConfirm).toHaveBeenLastCalledWith('abc', 'new-secret');
    expect(find('reset-done')).toBeDefined();
    await press('reset-sign-in');
    expect(back).toHaveBeenCalled();
  });

  test('with a code from an earlier message no new one is asked for', async () => {
    await open();
    await press('reset-switch-step');
    expect(find('reset-code')).toBeDefined();
    expect(find('reset-sent')).toBeUndefined();
    await press('reset-submit');
    expect(text()).toContain('Wklej kod z wiadomości.');
    expect(mockRequest).not.toHaveBeenCalled();
    expect(mockConfirm).not.toHaveBeenCalled();
  });

  test.each([
    [undefined, 'poproś osobę, od której masz tę aplikację'],
    ['help@example.com', 'pisząc na adres: help@example.com'],
  ])('a server that sends no messages says so (contact: %s)', async (contact, said) => {
    if (contact) process.env.EXPO_PUBLIC_SUPPORT_EMAIL = contact;
    mockRequest.mockResolvedValue(false);
    await open();
    await press('reset-submit');
    expect(find('reset-no-mail')).toBeDefined();
    expect(text()).toContain(said);
    expect(find('reset-code')).toBeUndefined();
  });

  test('no address, no request; no answer, said so', async () => {
    await open();
    await write({ 'reset-email': 'rider' });
    await press('reset-submit');
    expect(text()).toContain('Wpisz adres e-mail konta.');
    expect(mockRequest).not.toHaveBeenCalled();
    mockRequest.mockRejectedValue(new NetworkAppError('x'));
    await write({ 'reset-email': 'rider@example.com' });
    await press('reset-submit');
    expect(find('account-problem-offline')).toBeDefined();
  });
});
