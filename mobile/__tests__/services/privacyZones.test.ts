/** Zones as the server writes them (GeoJSON), and the place a new one is set in. */
import type { AxiosRequestConfig, InternalAxiosRequestConfig } from 'axios';
import * as Location from 'expo-location';

jest.mock('../../src/services/FirebaseService', () => ({ firebaseCapture: jest.fn() }));
jest.mock('expo-location', () => ({
  Accuracy: { High: 4 },
  requestForegroundPermissionsAsync: jest.fn(),
  hasServicesEnabledAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
}));

import { PrivacyService, api } from '../../src/services/api';
import { placeNow } from '../../src/services/placeNow';

let sent: AxiosRequestConfig;
function serverAnswers(status: number, data: unknown) {
  api.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    sent = config;
    return { status, data, statusText: '', headers: {}, config };
  };
}

test('the list comes without the places', async () => {
  serverAnswers(200, {
    type: 'FeatureCollection',
    features: [
      { id: 3, type: 'Feature', geometry: { type: 'Point', coordinates: [1, 2] }, properties: { label: 'Dom', radius: 500 } },
    ],
  });
  await expect(PrivacyService.getZones()).resolves.toEqual([{ id: '3', label: 'Dom', radius: 500 }]);
});

test.each([['<html>hotel</html>'], [{}], [[]]])('another answer is an error, not "no zones": %j', async (data) => {
  serverAnswers(200, data);
  await expect(PrivacyService.getZones()).rejects.toThrow();
});

test('a new zone is one point, longitude first', async () => {
  serverAnswers(201, {});
  await PrivacyService.createZone({ label: 'Dom', longitude: 1.5, latitude: 2.5, radius: 200 });
  expect(sent.url).toBe('/api/activities/privacy-zones/');
  expect(JSON.parse(sent.data as string)).toEqual({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [1.5, 2.5] },
    properties: { label: 'Dom', radius: 200 },
  });
});

describe('the place', () => {
  const position = (accuracy: number | null) => ({ coords: { longitude: 1.5, latitude: 2.5, accuracy } }) as never;
  beforeEach(() => {
    jest.mocked(Location.requestForegroundPermissionsAsync).mockResolvedValue({ status: 'granted' } as never);
    jest.mocked(Location.hasServicesEnabledAsync).mockResolvedValue(true);
    jest.mocked(Location.getCurrentPositionAsync).mockReset().mockResolvedValue(position(12));
  });

  test('is where the phone is', async () => {
    await expect(placeNow()).resolves.toEqual({ longitude: 1.5, latitude: 2.5 });
  });

  test('not allowed, switched off', async () => {
    jest.mocked(Location.hasServicesEnabledAsync).mockResolvedValue(false);
    await expect(placeNow()).resolves.toBe('off');
    jest.mocked(Location.requestForegroundPermissionsAsync).mockResolvedValue({ status: 'denied' } as never);
    await expect(placeNow()).resolves.toBe('noPermission');
    expect(Location.getCurrentPositionAsync).not.toHaveBeenCalled();
  });

  test.each([[null], [101]])('is not taken with the accuracy %s', async (accuracy) => {
    jest.mocked(Location.getCurrentPositionAsync).mockResolvedValue(position(accuracy));
    await expect(placeNow()).resolves.toBe('unsure');
  });

  test('is not waited for without end', async () => {
    jest.useFakeTimers();
    jest.mocked(Location.getCurrentPositionAsync).mockReturnValue(new Promise(() => undefined));
    const asked = placeNow();
    await jest.advanceTimersByTimeAsync(20_000);
    await expect(asked).resolves.toBe('unsure');
    jest.useRealTimers();
  });
});
