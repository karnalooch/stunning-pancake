/* eslint-env jest */
/**
 * Sending a ride with the screen off (#650). React Native stops its timers then, so here the
 * faked timers stand still unless a test moves them; only positions keep coming. The GPS code
 * is real, the server and the phone are those of support/gpsWorld.
 */
import { resetWorld, withoutGaps, world } from './support/gpsWorld';

jest.mock('../../src/services/gpsBackgroundProofLogging', () => ({
  isGpsBackgroundProofEnabled: () => false,
  logGpsBackgroundProof: () => undefined,
}));
jest.mock('@react-native-community/netinfo', () => require('./support/gpsWorld').factories.netInfo());
jest.mock('expo-location', () => require('./support/gpsWorld').factories.location());
jest.mock('expo-task-manager', () => require('./support/gpsWorld').factories.taskManager());
jest.mock('../../src/services/FirebaseService', () => ({
  firebaseCapture: jest.fn(),
  setAnalyticsEvent: jest.fn(),
}));
jest.mock('../../src/services/gpsLocalExport', () => ({ saveLocalRideSnapshot: async () => null }));
jest.mock('../../src/services/gpsWsIngest', () => ({
  WS_INGEST_ENABLED: false,
  postTelemetryBatchViaWs: async () => null,
}));
jest.mock('../../src/services/gpsTelemetryUrl', () => ({ TELEMETRY_URL: 'http://telemetry.test' }));
jest.mock('../../src/services/gpsEncryptedStorage', () => require('./support/gpsWorld').factories.encryptedStorage());
jest.mock('../../src/services/gpsFinalization', () => require('./support/gpsWorld').factories.finalization());
jest.mock('../../src/services/apiClient', () => require('./support/gpsWorld').factories.apiClient());
jest.mock('axios', () => require('./support/gpsWorld').factories.axios());

jest.setTimeout(30_000);

const RIDE = 901;
const S = 1_000;
const HIDDEN_GAP = 120 * S;

type Mgr = typeof import('../../src/services/GpsSyncManager');
let m: Mgr;
let ride: InstanceType<Mgr['GpsSyncManager']>;
let appState: { currentState: unknown };
let listeners: ((s: string) => void)[];
let requests: number;
let n: number;

const settle = async () => {
  for (let i = 0; i < 60; i += 1) await new Promise((r) => setImmediate(r));
};

function startProcess(): void {
  jest.resetModules();
  world().taskHandler = null;
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { AppState, Platform } = require('react-native') as typeof import('react-native');
  Platform.OS = 'android';
  appState = AppState as unknown as { currentState: unknown };
  listeners = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, cb: (s: string) => void) => {
    listeners.push(cb);
    return { remove: () => listeners.splice(listeners.indexOf(cb), 1) };
  }) as never);
  m = require('../../src/services/GpsSyncManager') as Mgr;
  /* eslint-enable @typescript-eslint/no-require-imports */
  appState.currentState = 'active';
  m.setActiveGpsOwner(1);
  ride = new m.GpsSyncManager('dev', 1);
}

function screen(state: 'active' | 'background'): void {
  appState.currentState = state;
  [...listeners].forEach((cb) => cb(state));
}

/** Time goes by on the phone, but no JS timer fires. */
const pass = (ms: number) => jest.setSystemTime(Date.now() + ms);

/** Returns once the recording of the position has ended, like the event of the task. */
async function position(): Promise<void> {
  n += 1;
  await world().taskHandler!({
    data: {
      locations: [{
        coords: { latitude: 52 + n * 0.0003, longitude: 21, altitude: 100, speed: 3, accuracy: 5 },
        timestamp: Date.now(),
      }],
    },
  });
}

async function positionAfter(ms: number): Promise<void> {
  pass(ms);
  await position();
  await settle();
}

const numbersOf = (key: string, of: (value: never) => number[]) =>
  (JSON.parse(world().mem.get(key) ?? '[]') as never[]).flatMap(of);
const stored = () => [
  ...numbersOf('gps_buffer', (p: { seq: number }) => [p.seq]),
  ...numbersOf('gps_outbox', (b: { points: { seq: number }[] }) => b.points.map((p) => p.seq)),
];
const received = () => world().batches.flatMap((b) => b.seqs);

/** A request that gets no answer until `answer` or `timeLimit` is called. */
function silentServer(): { answer: () => void; timeLimit: () => void } {
  let answer!: () => void;
  let timeLimit!: () => void;
  const gate = new Promise<void>((resolve, reject) => {
    answer = () => { world().gate = null; resolve(); };
    timeLimit = () => { world().gate = null; reject(new Error('timeout')); };
  });
  gate.catch(() => undefined);
  world().gate = gate;
  return { answer, timeLimit };
}

beforeEach(async () => {
  jest.useFakeTimers({ now: new Date('2026-12-20T10:00:00Z'), doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
  resetWorld();
  world().serverOwners.set(RIDE, 1);
  n = 0;
  requests = 0;
  world().onIngestRequest = () => { requests += 1; };
  startProcess();
  await ride.startTracking(RIDE);
});
afterEach(() => {
  m.stopGpsBackgroundSync();
  jest.useRealTimers();
});

test('positions send the ride while the timers stand still, every 2 minutes at most', async () => {
  screen('background');
  const sentAt: number[] = [];
  const start = Date.now();
  let stored1 = true;
  world().onIngestRequest = () => {
    sentAt.push((Date.now() - start) / S);
    stored1 = stored1 && stored().includes(n); // recorded first, sent afterwards
  };
  for (let i = 0; i < 50; i += 1) await positionAfter(10 * S);
  expect(sentAt).toEqual([10, 130, 250, 370, 490]);
  expect(stored1).toBe(true);
  expect(received()).toHaveLength(49);
  expect(withoutGaps(received())).toBe(true);
});

test('on the screen nothing changes: every 30 s by the timer, not by a position', async () => {
  for (let i = 1; i <= 3; i += 1) {
    await positionAfter(S);
    await positionAfter(S);
    expect(requests).toBe(i - 1);
    jest.advanceTimersByTime(30 * S);
    await settle();
    expect(requests).toBe(i);
  }
});

test('a timer that fires with the screen off does not send more often', async () => {
  screen('background');
  await positionAfter(S);
  expect(requests).toBe(1);
  for (let i = 0; i < 3; i += 1) {
    await position();
    jest.advanceTimersByTime(30 * S);
    await settle();
  }
  expect(requests).toBe(1);
  jest.advanceTimersByTime(30 * S);
  await settle();
  expect(requests).toBe(2);
});

test('a send just before the screen went off counts too', async () => {
  await position();
  jest.advanceTimersByTime(30 * S);
  await settle();
  screen('background');
  await positionAfter(10 * S);
  expect(requests).toBe(1);
  await positionAfter(HIDDEN_GAP);
  expect(requests).toBe(2);
});

test('a server without an answer stops neither the recording nor asks twice', async () => {
  const server = silentServer();
  screen('background');
  for (let i = 0; i < 60; i += 1) await positionAfter(10 * S);
  expect(requests).toBe(1);
  expect(stored().sort((a, b) => a - b)).toEqual(Array.from({ length: 60 }, (_, i) => i + 1));

  // Android's HTTP client gives up; no JS timer is needed for the next attempt.
  world().ingestFailures = 2;
  server.timeLimit();
  await settle();
  expect(requests).toBe(1);
  await positionAfter(10 * S); // the last attempt began long ago, so this one may ask
  expect(requests).toBe(3); // one stored batch and one new, as always
  for (let i = 0; i < 11; i += 1) await positionAfter(10 * S); // both failed: no loop
  expect(requests).toBe(3);
  await positionAfter(10 * S);
  expect(stored()).toEqual([]);
  expect(received()).toHaveLength(73);
  expect(withoutGaps(received())).toBe(true);
});

test('back on the screen while a batch is on its way: it is not sent again', async () => {
  const server = silentServer();
  screen('background');
  await positionAfter(S);
  expect(requests).toBe(1);
  screen('active');
  jest.advanceTimersByTime(30 * S);
  await settle();
  expect(requests).toBe(1);
  await position();
  server.answer();
  await settle();
  jest.advanceTimersByTime(30 * S);
  await settle();
  expect(received()).toEqual([1, 2]);
  expect(world().batches).toHaveLength(2);
  expect(stored()).toEqual([]);
});

test('a batch that failed is not repeated by a timer, also when the screen comes back', async () => {
  world().ingestFailures = 1;
  screen('background');
  await positionAfter(S);
  expect(requests).toBe(1);
  appState.currentState = 'active'; // without the sending of the return
  jest.advanceTimersByTime(20 * S);
  await settle();
  expect(requests).toBe(1);
});

test('the screen goes off during an attempt that fails: its repetition does not hold the batch', async () => {
  const server = silentServer();
  await position();
  jest.advanceTimersByTime(30 * S);
  await settle();
  screen('background');
  server.timeLimit();
  await settle();
  await positionAfter(HIDDEN_GAP);
  expect(received()).toEqual([1, 2]);
});

test.each([2, 5])('the phone is locked while attempt %i waits for its turn: the ride goes on by itself', async (failures) => {
  await position();
  world().ingestFailures = failures - 1;
  jest.advanceTimersByTime(30 * S);
  await settle();
  for (let i = 1; i < failures - 1; i += 1) {
    jest.advanceTimersByTime(2 ** i * S + 500);
    await settle();
  }
  expect(requests).toBe(failures - 1);
  screen('background');
  await settle();
  expect(requests).toBe(failures - 1); // given back, not repeated at once
  for (let i = 0; i < 180; i += 1) await positionAfter(10 * S);
  expect(new Set([...received(), ...stored()]).size).toBe(181);
  expect(stored().length).toBeLessThan(12);
  expect(withoutGaps(received())).toBe(true);
  screen('active');
  await settle();
  expect(stored()).toEqual([]);
});

test('the phone is locked while STOP waits to repeat the route: STOP ends', async () => {
  await position();
  await positionAfter(10 * S);
  world().patchFailures = 1;
  const stopped = ride.stopTracking();
  await settle();
  expect(received()).toEqual([]);
  screen('background');
  expect((await stopped).finalized).toBe(true);
  expect(received()).toEqual([1, 2]);
});

test('STOP while a batch is on its way ends the ride with every point once', async () => {
  const server = silentServer();
  screen('background');
  await positionAfter(S);
  await positionAfter(10 * S);
  screen('active');
  const stopped = ride.stopTracking();
  await settle();
  server.answer();
  await settle();
  await stopped;
  // The sending of the return to the screen may still carry the last point; then the delivery
  // after STOP ends the ride.
  for (let i = 0; i < 3; i += 1) {
    jest.advanceTimersByTime(10 * S);
    await settle();
  }
  expect(received()).toEqual([1, 2]);
  expect(world().finalizeCalls).toEqual([RIDE]);
});

test('nothing is sent for a locked session, a paused ride or a ride Android brought back', async () => {
  screen('background');
  m.lockGpsOwner();
  await positionAfter(HIDDEN_GAP);
  expect(stored()).toEqual([1]);
  m.setActiveGpsOwner(1);
  await ride.pauseTracking();
  await settle();
  const before = requests;
  await positionAfter(HIDDEN_GAP);
  expect(requests).toBe(before);
  await ride.resumeTracking();
  m.stopGpsBackgroundSync();

  startProcess(); // brought back for a position; the app was not opened
  appState.currentState = 'background';
  void position();
  await settle();
  expect(requests).toBe(before);
});

test('after a return to the screen the rarer sending is not called late, a real delay is', async () => {
  let late: boolean | undefined;
  ride.setUpdateCallback((stats) => { late = stats?.deliveryOverdue; });
  const look = () => { ride.setUpdateCallback((stats) => { late = stats?.deliveryOverdue; }); return late; };
  screen('background');
  await positionAfter(S);
  await positionAfter(10 * S);
  pass(115 * S);
  const server = silentServer();
  screen('active');
  expect(look()).toBe(false);
  await settle();
  pass(31 * S);
  expect(look()).toBe(true);
  server.answer();
  await settle();
  expect(look()).toBe(false);
});
