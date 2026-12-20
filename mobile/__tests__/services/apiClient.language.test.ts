import type { InternalAxiosRequestConfig } from 'axios';
import { api } from '../../src/services/apiClient';
import { useI18n } from '../../src/i18n/useI18n';

jest.mock('../../src/services/FirebaseService', () => ({
  firebaseCapture: jest.fn(),
}));

test('requests ask for the language of the app', async () => {
  const asked: unknown[] = [];
  const adapter = async (config: InternalAxiosRequestConfig) => {
    asked.push(config.headers['Accept-Language']);
    return { data: {}, status: 200, statusText: 'OK', headers: {}, config };
  };
  for (const locale of ['pl', 'en'] as const) {
    useI18n.getState().setLocale(locale);
    await api.get('/x/', { adapter });
  }
  expect(asked).toEqual(['pl', 'en']);
});
