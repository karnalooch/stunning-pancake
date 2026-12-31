/** What the app understands from the answers about the password. */
import type { AxiosRequestConfig, InternalAxiosRequestConfig } from 'axios';

jest.mock('../../src/services/FirebaseService', () => ({ firebaseCapture: jest.fn() }));

import { AccountService } from '../../src/services/accountApi';
import { api } from '../../src/services/apiClient';
import { NetworkAppError } from '../../src/services/appError';

let sent: AxiosRequestConfig;
/** The real client with its interceptors; only the network is replaced. */
function serverAnswers(status: number, data: unknown) {
  api.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    sent = config;
    const response = { status, data, statusText: '', headers: {}, config };
    if (!config.validateStatus || config.validateStatus(status)) return response;
    const { AxiosError } = jest.requireActual('axios');
    throw new AxiosError('refused', 'ERR_BAD_REQUEST', config, null, response);
  };
}
const body = () => JSON.parse(sent.data as string);

test('the password is changed', async () => {
  serverAnswers(200, { ok: true, message: 'Password changed successfully.' });
  await expect(AccountService.changePassword('old', 'new-secret')).resolves.toBe('done');
  expect(sent.url).toBe('/api/users/password/change/');
  expect(body()).toEqual({ old_password: 'old', new_password: 'new-secret' });
});

test.each([
  ['weak', { ok: false, error: 'Validation failed', details: { new_password: ['To hasło jest zbyt powszechne.'] } }],
  ['refused', { ok: false, error: 'Current password is incorrect.' }],
])('400: %s', async (answer, data) => {
  serverAnswers(400, data);
  await expect(AccountService.changePassword('old', 'new-secret')).resolves.toBe(answer);
  await expect(AccountService.confirmPasswordReset('code', 'new-secret')).resolves.toBe(answer);
  expect(sent.url).toBe('/api/users/password/reset/confirm/');
  expect(body()).toEqual({ token: 'code', new_password: 'new-secret' });
});

test.each([[429], [500]])('%s is an error with its status', async (status) => {
  serverAnswers(status, { detail: 'x' });
  await expect(AccountService.changePassword('old', 'new-secret')).rejects.toMatchObject({ context: { status } });
});

test('the request to delete the account: when it was made, or none', async () => {
  serverAnswers(201, { ok: true, data: { requested_at: '2026-12-30T10:00:00+00:00' } });
  await expect(AccountService.requestDeletion()).resolves.toBe('2026-12-30T10:00:00+00:00');
  expect([sent.method, sent.url]).toEqual(['post', '/api/users/me/deletion-request/']);
  serverAnswers(200, { ok: true, data: { requested_at: null } });
  await expect(AccountService.withdrawDeletion()).resolves.toBeNull();
  expect(sent.method).toBe('delete');
  serverAnswers(200, '<html>Sign in to the hotel</html>');
  await expect(AccountService.getDeletionRequest()).rejects.toBeInstanceOf(NetworkAppError);
});

test('200 from somebody else than the server is not a change', async () => {
  serverAnswers(200, '<html>Sign in to the hotel</html>');
  await expect(AccountService.changePassword('old', 'new-secret')).rejects.toBeInstanceOf(NetworkAppError);
});

test.each([
  [{ ok: true, data: { email_enabled: true } }, true],
  [{ ok: true, data: { email_enabled: false } }, false],
  // A server from before this answer.
  [{ ok: true, message: 'If an account exists, a reset email has been sent.' }, true],
])('does the server send messages: %j', async (data, expected) => {
  serverAnswers(200, data);
  await expect(AccountService.requestPasswordReset('rider@example.com')).resolves.toBe(expected);
  expect(body()).toEqual({ email: 'rider@example.com' });
});
