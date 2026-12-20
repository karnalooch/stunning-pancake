/** START, pause, resume and STOP are known to be going on until they end, also with an error (#560). */
const mockManager = { startTracking: jest.fn(), pauseTracking: jest.fn(), resumeTracking: jest.fn(), stopTracking: jest.fn() };
jest.mock('../../src/services/GpsSyncManager', () => ({
  GpsSyncManager: function Manager() {
    return mockManager;
  },
  PollingResolution: {},
}));
const mockCreate = jest.fn();
jest.mock('../../src/services/api', () => ({ ActivityService: { createSession: () => mockCreate() } }));
jest.mock('../../src/services/locationPermission', () => ({ requireRideLocationPermissions: async () => undefined }));
jest.mock('../../src/services/sessionDurability', () => ({ forgetOtherUnrecordedIntent: async () => undefined }));

import { isRideActionRunning } from '../../src/services/rideActions';
import {
  pauseRideSession,
  resumeRideSession,
  startRideSession,
  stopRideSession,
} from '../../src/services/rideSessionService';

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
