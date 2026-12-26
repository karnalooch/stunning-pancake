/** The time stood without a pause goes from the recording to the screens and the summary (item 141). */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import type { TrackingStats } from '../../src/services/gpsSyncStorage';

let mockUpdate: (stats: TrackingStats) => void = () => undefined;
let mockStop: {
  stoppedSeconds?: number; stoppedMeters?: number; distanceM?: number; unrecordedM?: number; unrecordedS?: number;
};
jest.mock('../../src/services/rideSessionService', () => ({
  getRideGpsManager: () => ({
    setUpdateCallback: (cb: (stats: TrackingStats) => void) => {
      mockUpdate = cb;
    },
    startStatsUpdates: () => undefined,
  }),
  restoreRideSessionIfNeeded: async () => 'active',
  stopRideSession: async () => ({ finalized: true, pendingUpload: 0, ...mockStop }),
  pauseRideSession: jest.fn(),
  resumeRideSession: jest.fn(),
  startRideSession: jest.fn(),
}));
jest.mock('../../src/services/GpsSyncManager', () => ({
  getOpenRideId: () => 501,
  getOpenRideState: () => null,
  getGpsSyncStatus: () => ({ pendingPoints: 0 }),
  hasUnfinishedRideOf: async () => false,
  isTrackingRecoveryPending: () => false,
  recoverGpsDataOnLaunch: async () => ({ pendingFinalization: 0 }),
  runManualGpsRecovery: jest.fn(),
  startGpsBackgroundSync: () => undefined,
  subscribeGpsDelivered: () => () => undefined,
  setActiveGpsOwner: () => undefined,
  setOfflineGpsOwner: () => undefined,
  lockGpsOwner: () => undefined,
}));
jest.mock('../../src/services/HapticService', () => ({ HapticService: { trigger: () => undefined } }));
jest.mock('../../src/game/progression', () => ({ recordRideComplete: () => undefined }));
jest.mock('../../src/game/quests', () => ({ syncRideQuestProgress: () => undefined }));
jest.mock('../../src/features/ride/controller/applyRideCompletionEffects', () => ({
  applyDurableRideCompletionEffects: () => undefined,
}));
jest.mock('../../src/bootstrap/e2eGpsRecoveryHarness', () => ({ runE2eGpsRecoveryHarnessIfEnabled: async () => undefined }));

import { useRideLifecycle } from '../../src/bootstrap/useRideLifecycle';

let ride: ReturnType<typeof useRideLifecycle>;
function Probe() {
  ride = useRideLifecycle();
  return null;
}
let tree: TestRenderer.ReactTestRenderer;

async function riding(): Promise<void> {
  mockStop = {};
  await act(async () => {
    tree = TestRenderer.create(<Probe />);
  });
  await act(async () => ride.onUserSessionReady(1));
  await act(async () =>
    mockUpdate({ distanceM: 10_000, rideWallClockS: 2100, stoppedS: 300, stoppedM: 120 } as TrackingStats),
  );
}
afterEach(() => act(() => tree.unmount()));

test('the screen gets it from the recording', async () => {
  await riding();
  expect(ride.stoppedS).toBe(300);
  expect(ride.stoppedM).toBe(120);
});

test('the summary gets the one on the screen when STOP gives none, and the view is cleared', async () => {
  await riding();
  await act(async () => void (await ride.handleStopRide()));
  expect(ride.rideFinishState?.summary?.stoppedS).toBe(300);
  expect(ride.rideFinishState?.summary?.stoppedM).toBe(120);
  expect(ride.stoppedS).toBe(0);
  expect(ride.stoppedM).toBe(0);
});

test('the summary gets the one recorded with STOP', async () => {
  await riding();
  mockStop = { stoppedSeconds: 400, stoppedMeters: 150 };
  await act(async () => void (await ride.handleStopRide()));
  expect(ride.rideFinishState?.summary?.stoppedS).toBe(400);
  expect(ride.rideFinishState?.summary?.stoppedM).toBe(150);
});

test('the summary gets the distance and the gap recorded with STOP, and those of the screen when STOP gives none (#864)', async () => {
  const summary = async (stop: typeof mockStop) => {
    await riding();
    await act(async () =>
      mockUpdate({ distanceM: 10_000, unrecordedM: 500, unrecordedS: 120, rideWallClockS: 2100 } as TrackingStats),
    );
    mockStop = stop;
    await act(async () => void (await ride.handleStopRide()));
    const { distanceKm, unrecordedKm, unrecordedS } = ride.rideFinishState!.summary!;
    return { distanceKm, unrecordedKm, unrecordedS };
  };
  // The time of a gap that is not known stays unknown, whatever the screen said before.
  expect(await summary({ distanceM: 10_020, unrecordedM: 900 })).toEqual({ distanceKm: 10.02, unrecordedKm: 0.9 });
  act(() => tree.unmount());
  expect(await summary({ distanceM: 0, unrecordedM: 0, unrecordedS: 0 })).toEqual({ distanceKm: 0, unrecordedKm: 0, unrecordedS: 0 });
  act(() => tree.unmount());
  expect(await summary({})).toEqual({ distanceKm: 10, unrecordedKm: 0.5, unrecordedS: 120 });
});
