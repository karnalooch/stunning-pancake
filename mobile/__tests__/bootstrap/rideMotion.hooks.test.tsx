/* eslint-env jest */
/**
 * The number of the ride and whether it stands or moves, as the ride screen will read them (#719,
 * P1). Real hooks on the real GPS pipeline; the phone and the server are fake, and so is the time.
 */
import { resetWorld, world } from '../services/support/gpsWorld';

// Every launch() loads the app again; on a cold transform cache the first one is slow.
jest.setTimeout(30_000);

jest.mock('../../src/services/gpsBackgroundProofLogging', () => ({
  isGpsBackgroundProofEnabled: () => false,
  logGpsBackgroundProof: () => undefined,
}));
jest.mock('@react-native-community/netinfo', () => require('../services/support/gpsWorld').factories.netInfo());
jest.mock('expo-location', () => require('../services/support/gpsWorld').factories.location());
jest.mock('expo-task-manager', () => require('../services/support/gpsWorld').factories.taskManager());
jest.mock('../../src/services/FirebaseService', () => ({
  firebaseCapture: jest.fn(),
  setAnalyticsEvent: jest.fn(),
  initFirebase: jest.fn(),
}));
jest.mock('../../src/services/gpsLocalExport', () => ({ saveLocalRideSnapshot: async () => null }));
jest.mock('../../src/services/gpsWsIngest', () => ({
  WS_INGEST_ENABLED: false,
  postTelemetryBatchViaWs: async () => null,
}));
jest.mock('../../src/services/gpsTelemetryUrl', () => ({ TELEMETRY_URL: 'http://telemetry.test' }));
jest.mock('../../src/services/gpsEncryptedStorage', () => require('../services/support/gpsWorld').factories.encryptedStorage());
jest.mock('../../src/services/gpsFinalization', () => require('../services/support/gpsWorld').factories.finalization());
jest.mock('axios', () => require('../services/support/gpsWorld').factories.axios());
jest.mock('../../src/services/apiClient', () => require('../services/support/gpsWorld').factories.apiClient());
jest.mock('../../src/services/api', () => ({
  ActivityService: {
    createSession: (body: Record<string, unknown>, handoff?: import('../../src/services/sessionDurability').SessionStartHandoff) =>
      require('../../src/services/sessionDurability').createSessionWithDurability(body, handoff),
  },
}));
jest.mock('../../src/game/progression', () => ({ recordRideComplete: jest.fn() }));
jest.mock('../../src/game/quests', () => ({ syncRideQuestProgress: jest.fn() }));
jest.mock('../../src/features/ride/controller/applyRideCompletionEffects', () => ({
  applyDurableRideCompletionEffects: jest.fn(),
}));
jest.mock('../../src/bootstrap/e2eGpsRecoveryHarness', () => ({
  runE2eGpsRecoveryHarnessIfEnabled: async () => undefined,
}));

type Seen = { isRecording: boolean; rideId: string | null; motion: string };
type Env = {
  ride: ReturnType<typeof import('../../src/bootstrap/useRideLifecycle').useRideLifecycle>;
  gps: typeof import('../../src/services/GpsSyncManager');
  act: typeof import('react-test-renderer').act;
  appState: (state: string) => void;
  unmount: () => void;
};
let env: Env;
/** Every render since the last look at them. */
let renders: Seen[] = [];
const now = () => renders.at(-1)!;
const motions = () => [...new Set(renders.map((r) => r.motion))];

const tick = async (rounds = 40) => {
  for (let i = 0; i < rounds; i += 1) await new Promise((r) => setImmediate(r));
};
const press = (action: () => Promise<unknown>) =>
  env.act(async () => {
    await action();
    await tick();
  });

async function launch(): Promise<void> {
  jest.resetModules();
  world().taskHandler = null;
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { AppState } = require('react-native') as typeof import('react-native');
  const listeners = new Set<(state: string) => void>();
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, cb: (state: string) => void) => {
    listeners.add(cb);
    return { remove: () => listeners.delete(cb) };
  }) as never);
  const React = require('react') as typeof import('react');
  const TestRenderer = require('react-test-renderer') as typeof import('react-test-renderer');
  const { useRideLifecycle } = require('../../src/bootstrap/useRideLifecycle');
  const { useRideMotion } = require('../../src/hooks/useRideMotion');
  const next = {
    gps: require('../../src/services/GpsSyncManager'),
    act: TestRenderer.act,
    appState: (state: string) => [...listeners].forEach((cb) => cb(state)),
  } as unknown as Env;
  /* eslint-enable @typescript-eslint/no-require-imports */
  function Harness() {
    next.ride = useRideLifecycle();
    const { motion, rideId } = useRideMotion(next.ride, true);
    renders.push({ isRecording: next.ride.isRecording, rideId, motion });
    return null;
  }
  let renderer!: import('react-test-renderer').ReactTestRenderer;
  env = next;
  renders = [];
  await press(async () => {
    renderer = TestRenderer.create(React.createElement(Harness));
  });
  env.unmount = () => next.act(() => renderer.unmount());
  await press(() => env.ride.onUserSessionReady(1));
}
/** The process dies; the store of the phone stays. */
function kill(): void {
  env.gps.stopGpsBackgroundSync();
  env.unmount();
  jest.clearAllTimers();
}

/** Metres north of the start, and where recording was last given a position. */
let north = 0;
let given: number | null = null;
type Gps = { accuracy?: number; told?: number; gps?: boolean };
/**
 * Seconds pass at this speed (m/s). The phone knows a new position every second and gives one to
 * recording every 10 m. `told`: the speed it reports; `gps: false`: it hears nothing.
 */
async function go(seconds: number, speed = 0, { accuracy = 5, told = speed, gps = true }: Gps = {}): Promise<void> {
  for (let i = 0; i < seconds; i += 1) {
    await env.act(async () => {
      await jest.advanceTimersByTimeAsync(1000);
      north += speed;
      if (gps) {
        const coords = {
          latitude: 52 + (north / 6371e3) * (180 / Math.PI), longitude: 21, altitude: 100, accuracy, speed: told,
        };
        const position = { coords, timestamp: Date.now() };
        world().lastKnown = () => position;
        if (given === null || Math.abs(north - given) >= 10) {
          given = north;
          await world().taskHandler!({ data: { locations: [position] } });
        }
      }
      await tick(5);
    });
  }
}
async function start(id: number): Promise<void> {
  world().nextSessionId = id;
  world().serverOwners.set(id, 1);
  given = null;
  await press(async () => expect(await env.ride.handleStartRide('BIKE')).toBe(true));
}
/** Long enough for the last 8 s to be without any way. */
const stop = () => go(14);

beforeEach(async () => {
  jest.useFakeTimers({
    now: Date.parse('2026-12-24T10:00:00Z'),
    doNotFake: ['setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask'],
  });
  jest.spyOn(performance, 'now').mockImplementation(() => Date.now());
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
  resetWorld();
  north = 0;
  given = null;
  await launch();
});
afterEach(() => {
  kill();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('START: the first render that moves already has the number of the ride', async () => {
  expect(now()).toEqual({ isRecording: false, rideId: null, motion: 'none' });
  renders = [];
  await start(601);
  const riding = renders.filter((r) => r.isRecording || r.motion !== 'none' || r.rideId !== null);
  expect(riding.length).toBeGreaterThan(0);
  for (const render of riding) expect(render).toEqual({ isRecording: true, rideId: '601', motion: 'moving' });
});

test('START recovery of the same paused ride shows pause, never moving or another GPS start', async () => {
  world().nextSessionId = 601;
  world().serverOwners.set(601, 1);
  // The slot and native task were saved, but acknowledging the intent failed.
  world().onWrite = (key) => {
    if (key === 'pending_sessions' && world().locationStarts > 0) throw new Error('intent clear refused');
  };
  await press(async () => expect(await env.ride.handleStartRide('BIKE')).toBe(false));
  expect(world().sessionCreateAttempts).toBe(1);
  const old = JSON.parse(world().mem.get('tracking_state')!);
  expect(old.startSlot).toBeDefined();
  // The phone's existing recording was paused before this view retried START.
  const { pauseRideSession } = require('../../src/services/rideSessionService') as typeof import('../../src/services/rideSessionService');
  await press(async () => expect(await pauseRideSession(1)).toBe(true));
  expect(env.gps.getOpenRideState()).toBe('paused');
  expect(JSON.parse(world().mem.get('pending_sessions')!)).toHaveLength(1);
  world().onWrite = null;

  const nativeStarts = world().locationStarts;
  renders = [];
  await press(async () => expect(await env.ride.handleStartRide('BIKE')).toBe(true));
  expect(env.ride).toMatchObject({ isRecording: true, rideId: '601', ridePaused: true, liveSpeed: 0 });
  expect(now()).toEqual({ isRecording: true, rideId: '601', motion: 'none' });
  expect(renders.every((render) => render.motion === 'none')).toBe(true);
  expect(world().locationStarts).toBe(nativeStarts);
  expect(world().sessionCreateAttempts).toBe(1);
  expect(world().mem.get('pending_sessions')).toBeUndefined();

  await press(async () => expect(await env.ride.resume()).toBe(true));
  expect(env.ride).toMatchObject({ rideId: '601', ridePaused: false });
  expect(now().motion).toBe('moving');
  expect(world().locationStarts).toBe(nativeStarts + 1);
  expect(world().sessionCreateAttempts).toBe(1);
});

test.each([
  ['the phone tells the speed', 5],
  ['the phone tells 0 for a speed it does not know', 0],
])('a rough GPS in the first minute, the distance is 0 while riding: not standing (%s)', async (_name, told) => {
  await start(601);
  renders = [];
  await go(50, 5, { accuracy: 30, told });
  expect(env.ride.liveDistanceKm).toBe(0);
  expect(motions()).toEqual(['moving']);
  // Accurate at last: the same ride can be seen standing.
  await go(10, 5);
  await stop();
  expect(now()).toMatchObject({ rideId: '601', motion: 'standing' });
});

test('the first position after a gap, not in the distance yet: not standing until 8 s of fresh readings', async () => {
  await start(601);
  await go(20, 5);
  await stop();
  expect(now().motion).toBe('standing');
  await go(10, 0, { gps: false }); // silence alone ends it
  expect(now().motion).toBe('moving');
  await go(110, 6, { gps: false });
  const before = env.ride.liveDistanceKm;

  renders = [];
  await go(1, 6, { told: 0 });
  expect(JSON.parse(world().mem.get('tracking_state')!).heldPosition).toBeDefined();
  await go(7);
  expect(env.ride.liveDistanceKm).toBe(before);
  expect(motions()).toEqual(['moving']);
  await go(7);
  expect(now().motion).toBe('standing');
});

test('back from the background: what was known before is gone before the phone answers', async () => {
  await start(601);
  await go(20, 5);
  await stop();
  expect(now().motion).toBe('standing');
  await env.act(async () => env.appState('background'));
  await go(60, 6);
  world().lastKnown = () => new Promise(() => undefined);
  await env.act(async () => env.appState('active'));
  expect(now()).toMatchObject({ rideId: '601', motion: 'moving' });
  await stop();
  expect(now().motion).toBe('standing');
});

test('pause and resume: the same number, nobody rides during it, and after it standing is proven anew', async () => {
  await start(601);
  await go(20, 5);
  await stop();
  await press(() => env.ride.pause());
  expect(now()).toEqual({ isRecording: true, rideId: '601', motion: 'none' });
  await go(30);
  expect(now().motion).toBe('none');

  renders = [];
  given = null;
  await press(() => env.ride.resume());
  await go(6);
  expect(motions().filter((motion) => motion !== 'none')).toEqual(['moving']);
  expect(now().rideId).toBe('601');
  await go(8);
  expect(now().motion).toBe('standing');
});

test.each(['active', 'paused'] as const)('restart during an %s ride: its number comes with it', async (state) => {
  await start(601);
  await go(20, 5);
  await stop();
  if (state === 'paused') await press(() => env.ride.pause());
  kill();
  await launch();

  const motion = state === 'paused' ? 'none' : 'moving';
  const riding = renders.filter((r) => r.isRecording || r.rideId !== null);
  expect(riding.length).toBeGreaterThan(0);
  for (const render of riding) expect(render).toEqual({ isRecording: true, rideId: '601', motion });
  if (state === 'paused') return;
  await stop();
  expect(now().motion).toBe('standing');
});

test('another ride: nothing of the one before it, neither the number nor the standing', async () => {
  await start(601);
  await go(20, 5);
  await stop();
  expect(now()).toMatchObject({ rideId: '601', motion: 'standing' });
  await press(() => env.ride.handleStopRide());
  expect(now()).toEqual({ isRecording: false, rideId: null, motion: 'none' });

  renders = [];
  await start(602);
  const riding = renders.filter((r) => r.isRecording || r.rideId !== null);
  expect(riding.length).toBeGreaterThan(0);
  for (const render of riding) expect(render).toEqual({ isRecording: true, rideId: '602', motion: 'moving' });
});
