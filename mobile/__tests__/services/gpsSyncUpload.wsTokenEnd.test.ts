/** The server ends a WebSocket with its ride token; the batch on the way is sent again. */
import type { GpsPoint } from '../../src/services/gpsSyncStorage';

const mockPost = jest.fn();
const mockToken = jest.fn();

jest.mock('axios', () => ({
  __esModule: true,
  default: {
    post: (...args: unknown[]) => mockPost(...args),
    isAxiosError: (error: { response?: unknown }) => error.response != null,
  },
}));
jest.mock('../../src/services/apiClient', () => ({
  getTelemetryIngestToken: (...args: unknown[]) => mockToken(...args),
}));
jest.mock('../../src/services/gpsTelemetryUrl', () => ({
  TELEMETRY_URL: 'https://telemetry.example.test',
}));
jest.mock('../../src/services/FirebaseService', () => ({ firebaseCapture: jest.fn() }));
jest.mock('../../src/services/gpsEncryptedStorage', () => ({
  getGpsStorage: () => null,
  initializeGpsStorage: jest.fn(),
}));

const point = { device_id: 'd', user_id: 7, activity_id: 42, lat: 10, lon: 10, seq: 11 } as GpsPoint;

/** Opens, takes the points and closes without an acknowledgement. */
class EndedSocket {
  static sent: unknown[] = [];
  onopen?: () => void;
  onclose?: (event: { code: number }) => void;
  constructor() {
    queueMicrotask(() => {
      this.onopen?.();
      this.onclose?.({ code: 4401 });
    });
  }
  send(message: string) {
    EndedSocket.sent.push(JSON.parse(message));
  }
  close() {}
}

test('a batch without an acknowledgement goes again with the same number and a new token', async () => {
  process.env.EXPO_PUBLIC_TELEMETRY_WS_INGEST = '1';
  const realSocket = global.WebSocket;
  global.WebSocket = EndedSocket as unknown as typeof WebSocket;
  jest.useFakeTimers({ doNotFake: ['queueMicrotask'] });
  let issued = 0;
  mockToken.mockImplementation(async () => ({ token: `token-${++issued}` }));
  mockPost
    .mockRejectedValueOnce({ response: { status: 401 } })
    .mockResolvedValueOnce({ data: { client_batch_id: 'batch-1', acked: true, inserted: 1 } });
  try {
    // Loaded here: the lane is switched on when the module is read.
    const { setActiveGpsOwner } = require('../../src/services/gpsOwner');
    const { uploadPointsWithRetry } = require('../../src/services/gpsSyncUpload');
    setActiveGpsOwner(7);
    const upload = uploadPointsWithRetry([point], 'batch-1');
    await jest.advanceTimersByTimeAsync(5_000);
    await expect(upload).resolves.toMatchObject({ acked: true });
  } finally {
    jest.useRealTimers();
    global.WebSocket = realSocket;
    delete process.env.EXPO_PUBLIC_TELEMETRY_WS_INGEST;
  }
  expect(EndedSocket.sent).toContainEqual([point]);
  const requests = mockPost.mock.calls.map(([, body, config]) => [
    body.client_batch_id,
    body.packets,
    config.headers.Authorization,
  ]);
  expect(requests).toEqual([
    ['batch-1', [point], 'Bearer token-1'],
    ['batch-1', [point], 'Bearer token-2'],
  ]);
});
