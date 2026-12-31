/**
 * Ride start/stop at service layer (Q-P1-4) — mocked API + GpsSyncManager.
 */

const mockCreateSession = jest.fn();
const mockStartTracking = jest.fn();
const mockStopTracking = jest.fn();
const mockSetUserId = jest.fn();
const mockAssertRideStart = jest.fn();
jest.mock('../../src/services/gpsEncryptedStorage', () => ({ initializeGpsStorage: async () => ({}) }));
jest.mock('../../src/services/sessionDurability', () => ({ forgetOtherUnrecordedIntent: async () => undefined }));

jest.mock('react-native-mmkv', () => ({
  createMMKV: jest.fn().mockImplementation(() => ({
    getString: jest.fn(() => 'device-test-1'),
    set: jest.fn(),
    remove: jest.fn(),
    clearAll: jest.fn(),
    getAllKeys: jest.fn(() => []),
    contains: jest.fn(() => false),
  })),
}));

const mockPermissions = jest.fn();
jest.mock('../../src/services/locationPermission', () => ({
  requireRideLocationPermissions: () => mockPermissions(),
}));

const mockAsk = jest.fn();
jest.mock('../../src/services/rideNotificationPermission', () => ({
  askForRideNotification: () => mockAsk(),
}));

jest.mock('../../src/services/api', () => ({
  ActivityService: {
    createSession: async (body: unknown, handoff: import('../../src/services/sessionDurability').SessionStartHandoff) => {
      handoff.preflight({} as never);
      const id = await mockCreateSession(body, handoff);
      handoff.received();
      await handoff.startTracking(id);
      return id;
    },
  },
}));

jest.mock('../../src/services/GpsSyncManager', () => ({
  GpsSyncManager: jest.fn().mockImplementation(() => ({
    startTracking: mockStartTracking,
    stopTracking: mockStopTracking,
    setUserId: mockSetUserId,
  })),
  PollingResolution: { BALANCED: 'balanced' },
  assertRideStartAllowed: (...args: unknown[]) => mockAssertRideStart(...args),
  isRideTrackingActive: jest.fn(() => false),
  resumeTrackingAfterRelaunch: jest.fn(),
}));

import { startRideSession, stopRideSession } from '../../src/services/rideSessionService';

describe('rideSessionService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCreateSession.mockResolvedValue(99);
    mockStartTracking.mockResolvedValue(undefined);
    mockStopTracking.mockResolvedValue({ finalized: true, pendingUpload: 0 });
  });

  test('startRideSession creates session then starts GPS tracking', async () => {
    const activityId = await startRideSession({ userId: 7, type: 'RUN', event_id: 3 });

    expect(activityId).toBe(99);
    expect(mockCreateSession).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'RUN',
        event_id: 3,
        start_time: expect.any(String),
      }),
      expect.objectContaining({ preflight: expect.any(Function), received: expect.any(Function), startTracking: expect.any(Function) }),
    );
    expect(mockStartTracking).toHaveBeenCalledWith(99, 'balanced');
  });

  test('without the location permissions no session is created', async () => {
    mockPermissions.mockRejectedValueOnce(new Error('refused'));
    await expect(startRideSession({ userId: 7 })).rejects.toThrow('refused');
    expect(mockCreateSession).not.toHaveBeenCalled();
    expect(mockStartTracking).not.toHaveBeenCalled();
  });

  test('notifications are asked about before the ride is created; no answer to them is needed', async () => {
    await startRideSession({ userId: 7 });
    expect(mockAsk.mock.invocationCallOrder[0]).toBeLessThan(mockCreateSession.mock.invocationCallOrder[0]!);
  });

  test('stopRideSession delegates to GpsSyncManager and returns upload state', async () => {
    mockStopTracking.mockResolvedValue({ finalized: false, pendingUpload: 4 });

    const result = await stopRideSession(7);

    expect(result).toEqual({ finalized: false, pendingUpload: 4 });
    expect(mockStopTracking).toHaveBeenCalledTimes(1);
  });

  test('startRideSession defaults type to BIKE', async () => {
    await startRideSession({ userId: null });

    expect(mockCreateSession).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'BIKE' }),
      expect.objectContaining({ preflight: expect.any(Function), startTracking: expect.any(Function) }),
    );
  });
});
