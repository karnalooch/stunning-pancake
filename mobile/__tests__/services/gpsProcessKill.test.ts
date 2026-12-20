/* eslint-env jest */
/**
 * The phone kills the process during a ride and Android brings it back in the
 * background (#493). The rules of expo-task-manager that matter here are
 * modelled in `AndroidTasks`; the GPS code is real.
 */
import { resetWorld, SEQ_BLOCK, world } from './support/gpsWorld';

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

// The first load of the app code is slow; a test that timed out would run into the next.
jest.setTimeout(30_000);

type Mgr = typeof import('../../src/services/GpsSyncManager');

const flush = async () => {
  for (let i = 0; i < 40; i += 1) await new Promise((r) => setImmediate(r));
};

/**
 * TaskService + RNHeadlessAppLoader of one process. An app loaded for an event
 * is closed once no event is unfinished: without a screen its JS is destroyed,
 * with one it only stops receiving events. Either way nothing arrives any more.
 */
class AndroidTasks {
  private unfinished = 0;
  closed = false;
  constructor(private readonly loadedForEvent: boolean) {}

  async deliver(locations: unknown[]): Promise<void> {
    if (this.closed) return;
    this.unfinished += 1;
    const finished = () => {
      this.unfinished -= 1;
    };
    void world().taskHandler!({ data: { locations } }).then(finished, finished);
    await flush();
    // Two seconds later:
    if (this.loadedForEvent && this.unfinished === 0) this.closed = true;
  }

  get idle(): boolean {
    return this.unfinished === 0;
  }
}

let m: Mgr;
let os: 'android' | 'ios';

function startProcess(loadedForEvent: boolean): AndroidTasks {
  jest.resetModules();
  world().taskHandler = null;
  /* eslint-disable @typescript-eslint/no-require-imports */
  require('react-native').Platform.OS = os;
  m = require('../../src/services/GpsSyncManager') as Mgr;
  /* eslint-enable @typescript-eslint/no-require-imports */
  m.setActiveGpsOwner(1);
  return new AndroidTasks(loadedForEvent);
}

let n = 0;
const point = () => {
  n += 1;
  return {
    coords: { latitude: 52 + n * 0.0003, longitude: 21, altitude: 100, speed: 3, accuracy: 5 },
    timestamp: Date.now() + n * 10_000,
  };
};

/** Numbers inside their blocks: a new process begins a new block (#542). */
const seqs = () =>
  (JSON.parse(world().mem.get('gps_buffer') ?? '[]') as { activity_id: number; seq: number }[])
    .filter((p) => p.activity_id === 901)
    .map((p) => p.seq % SEQ_BLOCK);

async function rideThenKill(): Promise<void> {
  const android = startProcess(false);
  await new m.GpsSyncManager('dev', 1).startTracking(901);
  await android.deliver([point()]);
  await android.deliver([point()]);
  expect(seqs()).toEqual([1, 2]);
  m.stopGpsBackgroundSync();
}

beforeEach(() => {
  resetWorld();
  world().serverOwners.set(901, 1);
  os = 'android';
  n = 0;
});
afterEach(() => m.stopGpsBackgroundSync());

describe('the process is killed during a ride and Android brings it back (#493)', () => {
  test('recording goes on before and after the app is opened, in the same ride', async () => {
    await rideThenKill();
    const android = startProcess(true);
    await android.deliver([point()]);
    await android.deliver([point()]);
    expect(android.closed).toBe(false); // closing here leaves a white screen
    expect(await m.restoreRideTrackingAfterRelaunch()).toBe('active');
    await android.deliver([point()]);
    await android.deliver([point()]);
    expect(seqs()).toEqual([1, 2, 1, 2, 3, 4]);
    expect(world().sessionCreates).toBe(0);
  });

  test('an altitude the phone does not know is sent as none, not as sea level (#523)', async () => {
    const android = startProcess(false);
    await new m.GpsSyncManager('dev', 1).startTracking(901);
    for (const altitude of [153.2, 0, null, -3.5]) {
      const next = point();
      await android.deliver([{ ...next, coords: { ...next.coords, altitude } }]);
    }
    const buffer = JSON.parse(world().mem.get('gps_buffer') ?? '[]') as { altitude_m: unknown }[];
    expect(buffer.map((p) => p.altitude_m)).toEqual([153.2, null, null, -3.5]);
  });

  test('an event that fails does not close the app either', async () => {
    await rideThenKill();
    const android = startProcess(true);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    world().onRead = () => {
      throw new Error('storage');
    };
    await android.deliver([point()]);
    world().onRead = null;
    await android.deliver([point()]);
    expect(seqs()).toEqual([1, 2, 1]);
  });

  test('opening the app starts the registered task again: only then may Android show its service', async () => {
    await rideThenKill();
    startProcess(true);
    expect(world().locationStarts).toBe(1);
    expect(await m.restoreRideTrackingAfterRelaunch()).toBe('active');
    expect(world().locationStarts).toBe(2);
    expect(world().locationStops).toBe(0);
  });

  test('the app left the screen meanwhile: the ride stays and the task starts at the next opening', async () => {
    await rideThenKill();
    startProcess(true);
    const listeners: ((s: string) => void)[] = [];
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { AppState } = require('react-native') as typeof import('react-native');
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, cb: (s: string) => void) => {
      listeners.push(cb);
      return { remove: () => listeners.splice(listeners.indexOf(cb), 1) };
    }) as never);
    world().locationStartFails = true;
    expect(await m.restoreRideTrackingAfterRelaunch()).toBe('active');
    expect(world().locationStarts).toBe(1);
    world().locationStartFails = false;
    [...listeners].forEach((cb) => cb('active'));
    await flush();
    expect(world().locationStarts).toBe(2);
    [...listeners].forEach((cb) => cb('active'));
    await flush();
    expect(world().locationStarts).toBe(2);
  });

  test.each([
    ['pl', '4VELO: jazda trwa', 'Zapis trasy'],
    ['en', '4VELO: ride in progress', 'Route recording'],
  ] as const)('the notification of the ride is in the language of the app (%s)', async (locale, title, body) => {
    startProcess(false);
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { useI18n } = require('../../src/i18n/useI18n') as typeof import('../../src/i18n/useI18n');
    useI18n.getState().setLocale(locale);
    await new m.GpsSyncManager('dev', 1).startTracking(901);
    expect(world().notification[0]).toBe(title);
    expect(world().notification[1]).toContain(body);
  });

  test('a paused ride stays paused: no task is started and nothing is recorded', async () => {
    const before = startProcess(false);
    const mgr = new m.GpsSyncManager('dev', 1);
    await mgr.startTracking(901);
    await before.deliver([point()]);
    await mgr.pauseTracking();
    m.stopGpsBackgroundSync();
    const starts = world().locationStarts;
    const android = startProcess(true);
    expect(await m.restoreRideTrackingAfterRelaunch()).toBe('paused');
    await android.deliver([point()]);
    expect(world().locationStarts).toBe(starts);
    expect(seqs()).toEqual([1]);
  });

  test('no event is kept open in a ride started normally, nor on iOS', async () => {
    const android = startProcess(false);
    await new m.GpsSyncManager('dev', 1).startTracking(901);
    await android.deliver([point()]);
    expect(android.idle).toBe(true);
    m.stopGpsBackgroundSync();
    os = 'ios';
    const ios = startProcess(true);
    await ios.deliver([point()]);
    expect(ios.idle).toBe(true);
  });
});
