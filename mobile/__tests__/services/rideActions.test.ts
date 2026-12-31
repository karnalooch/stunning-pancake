/** START, pause, resume and STOP are known to be going on until they end, also with an error (#560). */
const mockManager = { startTracking: jest.fn(), pauseTracking: jest.fn(), resumeTracking: jest.fn(), stopTracking: jest.fn() };
jest.mock('../../src/services/GpsSyncManager', () => ({
  GpsSyncManager: function Manager() {
    return mockManager;
  },
  PollingResolution: {},
  assertRideStartAllowed: jest.fn(),
}));
const mockCreate = jest.fn();
jest.mock('../../src/services/api', () => ({ ActivityService: { createSession: async (_body: unknown, handoff: import('../../src/services/sessionDurability').SessionStartHandoff) => {
  handoff.preflight({} as never);
  const id = await mockCreate();
  handoff.received();
  await handoff.startTracking(id);
  return id;
} } }));
jest.mock('../../src/services/gpsEncryptedStorage', () => ({ initializeGpsStorage: async () => ({}) }));
const mockPermissions = jest.fn(async () => undefined);
jest.mock('../../src/services/locationPermission', () => ({ requireRideLocationPermissions: () => mockPermissions() }));
jest.mock('../../src/services/sessionDurability', () => ({ forgetOtherUnrecordedIntent: async () => undefined }));

import { AppRestartingError, isRideActionRunning, rideActionCount, setAppRestarting } from '../../src/services/rideActions';
import {
  pauseRideSession,
  resumeRideSession,
  startRideSession,
  stopRideSession,
} from '../../src/services/rideSessionService';

test('START while the app restarts: refused before anything of a ride exists; works again after a failed restart', async () => {
  const before = rideActionCount();
  setAppRestarting(true);
  await expect(startRideSession({ userId: null })).rejects.toThrow(AppRestartingError);
  expect(mockPermissions).not.toHaveBeenCalled();
  expect(mockCreate).not.toHaveBeenCalled();
  expect(mockManager.startTracking).not.toHaveBeenCalled();
  expect([rideActionCount(), isRideActionRunning()]).toEqual([before, false]);
  setAppRestarting(false);
  mockCreate.mockResolvedValueOnce(501);
  await expect(startRideSession({ userId: null })).resolves.toBe(501);
  expect(mockManager.startTracking).toHaveBeenCalledTimes(1);
});

test.each([
  ['START', () => startRideSession({ userId: null }), mockCreate],
  ['pause', () => pauseRideSession(null), mockManager.pauseTracking],
  ['resume', () => resumeRideSession(null), mockManager.resumeTracking],
  ['STOP', () => stopRideSession(null), mockManager.stopTracking],
])('%s', async (_name, act, work) => {
  let fail!: (error: Error) => void;
  work.mockReturnValueOnce(new Promise((_, reject) => (fail = reject)));
  const doing = act();
  // At once, before the first answer of the phone or the server.
  expect(isRideActionRunning()).toBe(true);
  await new Promise((resolve) => setImmediate(resolve));
  expect(isRideActionRunning()).toBe(true);
  fail(new Error('x'));
  await expect(doing).rejects.toThrow('x');
  expect(isRideActionRunning()).toBe(false);
  work.mockResolvedValueOnce(1);
  await act();
  expect(isRideActionRunning()).toBe(false);
});
