// @vitest-environment jsdom
import type { InternalAxiosRequestConfig } from 'axios';
import { expect, test } from 'vitest';
import { apiClient } from './client';
import { useI18n } from '../i18n/useI18n';

test('requests ask for the language of the panel', async () => {
  const asked: unknown[] = [];
  const adapter = async (config: InternalAxiosRequestConfig) => {
    asked.push(config.headers['Accept-Language']);
    return { data: {}, status: 200, statusText: 'OK', headers: {}, config };
  };
  for (const locale of ['pl', 'en'] as const) {
    useI18n.getState().setLocale(locale);
    await apiClient.get('/x/', { adapter });
    await apiClient.post('/auth/token/', {}, { adapter });
  }
  expect(asked).toEqual(['pl', 'pl', 'en', 'en']);
});
