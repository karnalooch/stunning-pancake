/** A changed password ends every session: this phone takes new tokens and keeps its rider and rides. */
jest.mock('../../src/services/FirebaseService', () => ({ firebaseCapture: jest.fn() }));
const mockChange = jest.fn();
jest.mock('../../src/services/accountApi', () => ({
  AccountService: { changePassword: (...args: unknown[]) => mockChange(...args) },
}));
const mockLogin = jest.fn();
const mockProfile = jest.fn();
const mockToken = jest.fn();
jest.mock('../../src/services/api', () => ({
  AuthService: { login: (...args: unknown[]) => mockLogin(...args), getProfile: () => mockProfile() },
  setAuthToken: (token: string) => mockToken(token),
}));

import { authTokenStorage } from '../../src/services/authTokenStorage';
import { getActiveGpsOwner, getGpsSessionEpoch, setActiveGpsOwner } from '../../src/services/gpsOwner';
import { changePassword } from '../../src/services/passwordChange';

beforeEach(async () => {
  jest.clearAllMocks();
  authTokenStorage.__resetForTests();
  await authTokenStorage.setTokens('old-access', 'old-refresh');
  await authTokenStorage.setAccountId(7);
  setActiveGpsOwner(7);
  mockChange.mockResolvedValue('done');
  mockLogin.mockResolvedValue({ access: 'new-access', refresh: 'new-refresh' });
});

test('new tokens, the same rider and the same session', async () => {
  const epoch = getGpsSessionEpoch();
  await expect(changePassword('rider', 'old', 'new-secret')).resolves.toBe('changed');
  expect(mockLogin).toHaveBeenCalledWith('rider', 'new-secret');
  expect(mockToken).toHaveBeenCalledWith('new-access');
  await expect(authTokenStorage.getRefreshToken()).resolves.toBe('new-refresh');
  await expect(authTokenStorage.getAccountId()).resolves.toBe(7);
  expect(getActiveGpsOwner()).toBe(7);
  expect(getGpsSessionEpoch()).toBe(epoch);
});

test('without the name on the phone it is asked for before the change', async () => {
  mockProfile.mockResolvedValue({ id: 7, username: 'rider' });
  await expect(changePassword(undefined, 'old', 'new-secret')).resolves.toBe('changed');
  expect(mockLogin).toHaveBeenCalledWith('rider', 'new-secret');
  mockChange.mockClear();
  mockProfile.mockRejectedValue(new Error('offline'));
  await expect(changePassword(undefined, 'old', 'new-secret')).rejects.toThrow('offline');
  expect(mockChange).not.toHaveBeenCalled();
});

test.each(['weak', 'refused'])('%s: nothing changes', async (answer) => {
  mockChange.mockResolvedValue(answer);
  await expect(changePassword('rider', 'old', 'new-secret')).resolves.toBe(answer);
  expect(mockLogin).not.toHaveBeenCalled();
});

test('changed, but the new tokens did not come', async () => {
  mockLogin.mockRejectedValue(new Error('offline'));
  await expect(changePassword('rider', 'old', 'new-secret')).resolves.toBe('signInAgain');
  expect(mockToken).not.toHaveBeenCalled();
});

test('somebody else signed in meanwhile: their session is left alone', async () => {
  mockLogin.mockImplementation(async () => {
    setActiveGpsOwner(8);
    return { access: 'new-access', refresh: 'new-refresh' };
  });
  await expect(changePassword('rider', 'old', 'new-secret')).resolves.toBe('signInAgain');
  expect(mockToken).not.toHaveBeenCalled();
  await expect(authTokenStorage.getRefreshToken()).resolves.toBe('old-refresh');
});
