/* eslint-env jest */
/** Two people take turns on one phone (#471): what is one's own stays one's own, and no ride is lost. */
import { resetWorld, world } from './support/gpsWorld';

const mockMem = new Map<string, string>();
jest.mock('../../src/services/mmkvStorage', () => ({
  createAppMmkv: () => ({
    getString: (key: string) => mockMem.get(key),
    set: (key: string, value: string) => void mockMem.set(key, value),
    delete: (key: string) => void mockMem.delete(key),
    getAllKeys: () => [...mockMem.keys()],
  }),
}));
jest.mock('../../src/services/gpsBackgroundProofLogging', () => ({
  isGpsBackgroundProofEnabled: () => false,
  logGpsBackgroundProof: () => undefined,
}));
jest.mock('@react-native-community/netinfo', () => require('./support/gpsWorld').factories.netInfo());
jest.mock('expo-location', () => require('./support/gpsWorld').factories.location());
jest.mock('expo-task-manager', () => require('./support/gpsWorld').factories.taskManager());
jest.mock('../../src/services/FirebaseService', () => ({ firebaseCapture: jest.fn(), setAnalyticsEvent: jest.fn() }));
jest.mock('../../src/services/gpsLocalExport', () => ({ saveLocalRideSnapshot: async () => null }));
jest.mock('../../src/services/gpsWsIngest', () => ({ WS_INGEST_ENABLED: false, postTelemetryBatchViaWs: async () => null }));
jest.mock('../../src/services/gpsTelemetryUrl', () => ({ TELEMETRY_URL: 'http://telemetry.test' }));
jest.mock('../../src/services/gpsEncryptedStorage', () => require('./support/gpsWorld').factories.encryptedStorage());
jest.mock('../../src/services/gpsFinalization', () => require('./support/gpsWorld').factories.finalization());
jest.mock('../../src/services/apiClient', () => require('./support/gpsWorld').factories.apiClient());
jest.mock('axios', () => {
  const server = require('./support/gpsWorld').factories.axios();
  return { ...server, default: { ...server.default, isAxiosError: (e: { response?: unknown }) => e.response !== undefined } };
});
// The tries of one sending follow each other at once.
jest.mock('../../src/services/waitOnScreen', () => ({ waitOnScreen: async () => true }));

const A = 1;
const B = 12;

/** The app starts again: its memory is lost, the phone keeps what was stored. */
function launch() {
  jest.resetModules();
  world().taskHandler = null;
  /* eslint-disable @typescript-eslint/no-require-imports */
  return {
    gps: require('../../src/services/GpsSyncManager') as typeof import('../../src/services/GpsSyncManager'),
    keys: require('../../src/services/accountKeys') as typeof import('../../src/services/accountKeys'),
    marks: require('../../src/bootstrap/storage') as typeof import('../../src/bootstrap/storage'),
    rider: (require('../../src/services/RiderPreferencesService') as typeof import('../../src/services/RiderPreferencesService'))
      .RiderPreferencesService,
    screens: require('../../src/ride/screenLayout') as typeof import('../../src/ride/screenLayout'),
    fields: require('../../src/ride/layouts') as typeof import('../../src/ride/layouts'),
  };
  /* eslint-enable @typescript-eslint/no-require-imports */
}
type App = ReturnType<typeof launch>;
let app: App;
const signIn = (account: number | null) => app.gps.setActiveGpsOwner(account);

/** What a screen opened now for `owner` reads and writes. */
const own = (owner = app.gps.getActiveGpsOwner()) => app.keys.accountStorage(app.marks.getAppStorage(), owner);
/** Everything personal, as the screens read it. */
const seen = ({ rider, screens, fields } = app) => ({
  weight: rider.getWeightKg(),
  maxHr: rider.getMaxHr(),
  layout: screens.loadScreenLayout(own()),
  previous: screens.loadPreviousLayout(own()),
  profile: fields.loadStoredLayouts(app.gps.getActiveGpsOwner()).activeProfile,
});
/** Everything is set on screens opened for `owner`, each value of their own. */
function setAll(weight: number, data: 'clock' | 'battery', profile: 'training' | 'race', owner = app.gps.getActiveGpsOwner()) {
  const { rider, screens, fields } = app;
  const layout = { screens: [{ fields: [{ data, size: 'large' as const }] }] };
  rider.setWeightKg(weight, owner);
  rider.setMaxHr(weight + 100, owner);
  screens.rememberPreviousLayout(own(owner), { rideId: String(weight), layout });
  fields.saveStoredLayouts({ ...fields.createDefaultStoredLayouts(), activeProfile: profile }, owner);
  screens.saveScreenLayout(own(owner), layout); // the last one: it throws when it is not stored
  return { weight, maxHr: weight + 100, layout, previous: { rideId: String(weight), layout }, profile };
}
let nothing: ReturnType<typeof seen>;

beforeEach(() => {
  mockMem.clear();
  resetWorld();
  app = launch();
  nothing = seen();
});
afterEach(() => app.gps.stopGpsBackgroundSync());

describe('what a person has set', () => {
  test('is seen and changed only by its account, also after a restart and without coverage', () => {
    expect(nothing).toMatchObject({ weight: 72, maxHr: 192, previous: null, profile: 'road' });
    signIn(A);
    const ofA = setAll(61, 'clock', 'race');
    expect(seen()).toEqual(ofA);

    signIn(B);
    expect(seen()).toEqual(nothing);
    const ofB = setAll(95, 'battery', 'training');
    app.screens.forgetPreviousLayout(own());

    app.gps.lockGpsOwner(); // an expired session: who it is, is not known
    expect(seen()).toEqual(nothing);

    app = launch();
    app.gps.setOfflineGpsOwner(A);
    expect(seen()).toEqual(ofA);
    signIn(B);
    expect(seen()).toEqual({ ...ofB, previous: null });
  });

  test('with nobody signed in nothing is written, and the editor hears that its layout was not saved', () => {
    expect(() => setAll(50, 'clock', 'race')).toThrow('not stored');
    app.screens.forgetPreviousLayout(own());
    expect([...mockMem]).toEqual([]);
  });

  test.each([['another account signed in', B], ['nobody is signed in', null]])(
    'a screen still open for the account before, when %s: nothing is written for anyone',
    (_name, next) => {
      signIn(A);
      setAll(61, 'clock', 'race');
      const kept = [...mockMem];
      signIn(next);
      expect(() => setAll(95, 'battery', 'training', A)).toThrow('not stored');
      app.screens.forgetPreviousLayout(own(A));
      expect(app.screens.loadPreviousLayout(own(A))).toBeNull();
      expect([...mockMem]).toEqual(kept);
    },
  );

  describe('in the older version, shared by the whole phone', () => {
    beforeEach(() => {
      signIn(A);
      setAll(61, 'clock', 'race');
      // The same values under the names of the older version.
      for (const [key, value] of [...mockMem]) {
        mockMem.delete(key);
        mockMem.set(key.replace(/_1$/, ''), value);
      }
      signIn(null);
    });

    /** What is kept for no account, by key. */
    const aside = (key: string) =>
      [...mockMem].filter(([name]) => name.startsWith(`${key}_unassigned`)).sort().map(([, value]) => value);
    const shared = () => SHARED.filter((key) => mockMem.has(key));
    const SHARED = [
      'ride_data_field_layouts', 'ride_screen_layout', 'ride_screen_layout_previous', 'rider_max_hr', 'rider_weight_kg',
    ];

    test.each<[string, number[]]>([
      ['one account finished onboarding, a second one did not', [A]],
      ['two accounts', [A, B]],
      ['no mark', []],
    ])('is shown to no account and kept: %s', (_name, marked) => {
      const before = SHARED.map((key) => mockMem.get(key));
      expect(shared()).toEqual(SHARED);
      marked.forEach(app.marks.setOnboardingCompleteForUser);
      app.keys.settleSharedData();
      expect(shared()).toEqual([]);
      expect(SHARED.map(aside)).toEqual(before.map((value) => [value]));
      for (const account of [A, B]) {
        signIn(account);
        expect(seen()).toEqual(nothing);
      }
      // The rider sets it again, and that stays.
      signIn(A);
      const ofA = setAll(64, 'battery', 'training');
      app = launch();
      app.keys.settleSharedData();
      signIn(A);
      expect(seen()).toEqual(ofA);
    });

    test('an older version that comes back again and again: own values stay, every shared one is kept once', () => {
      app.marks.setOnboardingCompleteForUser(A);
      app.keys.settleSharedData();
      signIn(A);
      const ofA = setAll(64, 'battery', 'training');
      for (const left of ['99', '99', '61', '70']) {
        mockMem.set('rider_weight_kg', left); // what the older version left
        app = launch();
        app.keys.settleSharedData();
        app.keys.settleSharedData();
        signIn(A);
        expect(seen()).toEqual(ofA);
        signIn(B);
        expect(seen()).toEqual(nothing);
      }
      expect(aside('rider_weight_kg')).toEqual(['61', '99', '70']);
      expect(shared()).toEqual([]);
    });

    test('newer shared progress next to the own one is put aside, not deleted', () => {
      app.marks.setOnboardingCompleteForUser(A);
      mockMem.set('game_progression_v1_1', 'own');
      mockMem.set('game_progression_v1', 'newer');
      app.keys.settleSharedData();
      expect(mockMem.get('game_progression_v1_1')).toBe('own');
      expect(aside('game_progression_v1')).toEqual(['newer']);
    });

    test('killed at every write: the next launch ends in the same place, and no value is ever missing', () => {
      app.marks.setOnboardingCompleteForUser(A);
      mockMem.set('game_progression_v1', 'progress');
      mockMem.set('rider_weight_kg_unassigned', '58'); // set aside before
      const start = [...mockMem];
      const values = new Set(start.map(([, value]) => value));
      const write = mockMem.set.bind(mockMem);
      const remove = mockMem.delete.bind(mockMem);
      const restore = () => {
        mockMem.clear();
        start.forEach(([key, value]) => write(key, value));
      };
      app.keys.settleSharedData();
      const end = [...mockMem].sort();

      let deaths = 0;
      for (let at = 1; ; at += 1) {
        restore();
        let ops = 0;
        const die = () => {
          ops += 1;
          if (ops === at) throw new Error('killed');
        };
        mockMem.set = (key, value) => (die(), write(key, value));
        mockMem.delete = (key) => (die(), remove(key));
        app = launch();
        let killed = false;
        try {
          app.keys.settleSharedData();
        } catch {
          killed = true;
        }
        Object.assign(mockMem, { set: write, delete: remove });
        expect(new Set(mockMem.values())).toEqual(values);
        if (!killed) break;
        deaths += 1;
        app = launch();
        app.keys.settleSharedData();
        expect([...mockMem].sort()).toEqual(end);
      }
      expect(deaths).toBe(12); // a write and a delete of each of the six
    });

    test('is not deleted when the phone does not store it; the next launch finishes', () => {
      const write = mockMem.set.bind(mockMem);
      const full = jest.spyOn(mockMem, 'set').mockReturnValue(mockMem);
      app.keys.settleSharedData();
      expect(shared()).toEqual(SHARED);
      full.mockImplementation(write);
      app.keys.settleSharedData();
      expect([shared(), aside('rider_weight_kg')]).toEqual([[], ['61']]);
    });
  });
});

describe('a ride that was not sent', () => {
  const RIDE = 801;
  const refuse = () => {
    throw Object.assign(new Error('HTTP 403'), { response: { status: 403 } });
  };
  /** Account A rides and ends the ride; the server refuses all of it. */
  async function refusedRideOfA() {
    signIn(A);
    world().onIngestRequest = refuse;
    world().onFinalizeRequest = refuse;
    world().onPatchRequest = refuse;
    const ride = new app.gps.GpsSyncManager('dev', A);
    await ride.startTracking(RIDE);
    const locations = [0, 1, 2, 3].map((i) => ({
      coords: { latitude: 52 + i * 0.0003, longitude: 21, altitude: 100, speed: 3, accuracy: 5 },
      timestamp: 1_900_000_000_000 + i * 10_000,
    }));
    await world().taskHandler!({ data: { locations } });
    await ride.stopTracking();
  }
  const send = async () => {
    await app.gps.recoverGpsDataOnLaunch();
    await app.gps.runManualGpsRecovery();
  };
  const restart = () => {
    app.gps.stopGpsBackgroundSync();
    app = launch();
  };

  test('refused by the server: stays in the phone, unseen and unsent for the next account, sent once for its owner', async () => {
    await refusedRideOfA();
    await send(); // refused again
    expect(world().batches).toEqual([]);
    expect(app.gps.isTrackingRecoveryPending()).toBe(true);

    restart();
    signIn(B);
    const requests = jest.fn();
    world().onIngestRequest = requests;
    world().onFinalizeRequest = requests;
    world().onPatchRequest = requests;
    expect(await app.gps.restoreRideTrackingAfterRelaunch()).toBeNull();
    await send();
    expect(app.gps.isTrackingRecoveryPending()).toBe(false);
    signIn(null);
    await send();
    expect(requests).not.toHaveBeenCalled();

    restart();
    signIn(A);
    expect(app.gps.isTrackingRecoveryPending()).toBe(true);
    await send();
    await send();
    expect(world().batches.map(({ activityId, seqs }) => [activityId, seqs])).toEqual([[RIDE, [1, 2, 3, 4]]]);
    expect([...world().finalized.keys()]).toEqual([RIDE]);
    expect(app.gps.isTrackingRecoveryPending()).toBe(false);
  });
});

describe('recording owner boundary (#471)', () => {
  const ID = 1801;
  const point = (i: number) => ({
    coords: { latitude: 52 + i * 0.0003, longitude: 21, altitude: 100, speed: 5, accuracy: 5 },
    timestamp: 1_900_000_000_000 + i * 10_000,
  });
  const deliver = async (i: number) => {
    await world().taskHandler!({ data: { locations: [point(i)] } });
  };
  const slot = () => JSON.parse(world().mem.get('tracking_state')!);
  const aData = () => ['gps_buffer', 'gps_buffer_overflow', 'gps_outbox'].map((key) => world().mem.get(key));

  test.each([
    ['read', B], ['write', B], ['read', null], ['write', null],
  ] as const)('failed tracking-state %s on switch/logout to %s: fence survives restart until intentional resume', async (fault, next) => {
    signIn(A);
    const ride = new app.gps.GpsSyncManager('dev', A);
    await ride.startTracking(ID);
    world().online = false;
    await deliver(0);
    await deliver(1);
    const old = aData();
    const before = slot();
    const refuse = (key: string) => {
      if (key === 'tracking_state') {
        world().onRead = null;
        world().onWrite = null;
        throw new Error('injected tracking state failure');
      }
    };
    if (fault === 'read') world().onRead = refuse;
    else world().onWrite = refuse;
    expect(() => signIn(next)).not.toThrow();
    const boundary = world().mem.get('gps_owner_recording_boundary');
    const unchanged = slot();
    const fenced = app.gps.recordingRide();

    // Android may bring the callback back in a genuinely fresh JS process.
    app.gps.stopGpsBackgroundSync();
    app = launch();
    await deliver(2);
    expect(aData()).toEqual(old);
    expect(boundary).toBeDefined();
    expect(unchanged).toEqual(before);
    expect(fenced).toBeNull();
    expect(slot()).toMatchObject({ activityId: ID, userId: A, isTracking: false, isPaused: true });
    signIn(A);
    expect(await app.gps.restoreRideTrackingAfterRelaunch(A)).toBe('paused');
    expect(app.gps.recordingRide()).toBeNull();
    await deliver(3);
    expect(aData()).toEqual(old);
    expect(await new app.gps.GpsSyncManager('dev', A).resumeTracking()).toBe(true);
    expect(app.gps.recordingRide()?.id).toBe(ID);
  });

  const refuseTrackingReads = (key: string) => {
    if (key === 'tracking_state') throw new Error('tracking state persistently unreadable');
  };
  const drain = async () => {
    for (let i = 0; i < 10; i += 1) await new Promise<void>((done) => setImmediate(done));
  };

  test.each([B, null])('persistent tracking read refusal on explicit owner loss to %s physically stops the producer', async (next) => {
    signIn(A);
    const ride = new app.gps.GpsSyncManager('dev', A);
    await ride.startTracking(ID);
    world().online = false;
    await deliver(0);
    await deliver(1);
    const old = aData();
    const starts = world().locationStarts;
    const stops = world().locationStops;
    world().onRead = refuseTrackingReads;
    try {
      expect(() => signIn(next)).not.toThrow();
      await drain();
      expect(world().taskRegistered).toBe(false);
      expect(world().locationStops).toBe(stops + 1);
      expect(JSON.parse(world().mem.get('gps_owner_recording_boundary')!)).toMatchObject({
        allowedOwner: next, explicitLoss: true,
      });
      // A late Android callback has no readable slot, and cannot append.
      await expect(deliver(2)).rejects.toThrow('tracking state persistently unreadable');
      await drain();
      expect(aData()).toEqual(old);
      expect(world().taskRegistered).toBe(false);
    } finally { world().onRead = null; }
    signIn(A);
    expect(await app.gps.restoreRideTrackingAfterRelaunch(A)).toBe('paused');
    expect(world().locationStarts).toBe(starts);
    expect(await ride.resumeTracking()).toBe(true);
    expect(world().locationStarts).toBe(starts + 1);
  });

  test('persistent read refusal during a temporary lock and same-owner confirmation never forces native shutdown', async () => {
    signIn(A);
    const ride = new app.gps.GpsSyncManager('dev', A);
    await ride.startTracking(ID);
    const stops = world().locationStops;
    world().onRead = refuseTrackingReads;
    try {
      app.gps.lockGpsOwner();
      signIn(A);
      await drain();
      expect(world().taskRegistered).toBe(true);
      expect(world().locationStops).toBe(stops);
      expect(JSON.parse(world().mem.get('gps_owner_recording_boundary')!)).not.toHaveProperty('explicitLoss');
    } finally { world().onRead = null; }
    await deliver(0);
    expect(app.gps.recordingRide()?.id).toBe(ID);
    expect(world().locationStops).toBe(stops);
  });

  test('new owner START waits until the delayed explicit shutdown has finished', async () => {
    signIn(A);
    await new app.gps.GpsSyncManager('dev', A).startTracking(ID);
    const starts = world().locationStarts;
    let finish!: () => void;
    world().nativeStopGate = new Promise<void>((done) => { finish = done; });
    world().onRead = refuseTrackingReads;
    signIn(B);
    world().onRead = null;
    const starting = new app.gps.GpsSyncManager('dev', B).startTracking(ID + 1);
    await drain();
    expect(world().locationStarts).toBe(starts);
    expect(slot()).toMatchObject({ activityId: ID, userId: A, isPaused: true });
    finish();
    world().nativeStopGate = null;
    await starting;
    expect(world().taskRegistered).toBe(true);
    expect(world().events.filter((e) => e === 'gps:off' || e === 'gps:on').slice(-2)).toEqual(['gps:off', 'gps:on']);
    expect(app.gps.recordingRide()).toMatchObject({ id: ID + 1, owner: B });
  });

  test('an old native START completing after forced shutdown is stopped again before B START', async () => {
    signIn(A);
    let finish!: () => void;
    world().nativeStartGate = new Promise<void>((done) => { finish = done; });
    const first = new app.gps.GpsSyncManager('dev', A).startTracking(ID);
    const failed = expect(first).rejects.toThrow('Ride was stopped or suspended');
    await drain();
    expect(slot()).toMatchObject({ activityId: ID, userId: A, isTracking: true });
    expect(world().locationStarts).toBe(0);
    world().onRead = refuseTrackingReads;
    signIn(B);
    world().onRead = null;
    const second = new app.gps.GpsSyncManager('dev', B).startTracking(ID + 1);
    await drain();
    expect(slot()).toMatchObject({ activityId: ID, userId: A, isPaused: true });
    expect(world().locationStarts).toBe(0);
    expect(world().taskRegistered).toBe(false);
    world().nativeStartGate = null;
    finish();
    await failed;
    await second;
    expect(world().events.filter((e) => e === 'gps:off' || e === 'gps:on').slice(-3)).toEqual(['gps:on', 'gps:off', 'gps:on']);
    expect(world().taskRegistered).toBe(true);
    expect(app.gps.recordingRide()).toMatchObject({ id: ID + 1, owner: B });
  });

  test('native stop refusal is not treated as stopped: callback retries and cannot add A points', async () => {
    signIn(A);
    await new app.gps.GpsSyncManager('dev', A).startTracking(ID);
    world().online = false;
    await deliver(0);
    await deliver(1);
    const old = aData();
    let fail!: (error: Error) => void;
    world().nativeStopGate = new Promise<void>((_done, reject) => { fail = reject; });
    world().onRead = refuseTrackingReads;
    signIn(B);
    fail(new Error('native stop refused'));
    await drain();
    expect(world().taskRegistered).toBe(true);
    expect(world().mem.get('gps_owner_recording_boundary')).toBeDefined();
    world().nativeStopGate = null;
    // The real callback retries shutdown even while tracking storage is unreadable.
    await deliver(2);
    expect(world().taskRegistered).toBe(false);
    expect(aData()).toEqual(old);
    world().onRead = null;
    signIn(A);
    expect(await app.gps.restoreRideTrackingAfterRelaunch(A)).toBe('paused');
  });

  test('a successful durable account pause still retains native stop failure until retry confirms absence', async () => {
    signIn(A);
    await new app.gps.GpsSyncManager('dev', A).startTracking(ID);
    world().online = false;
    await deliver(0);
    await deliver(1);
    const old = aData();
    let fail!: (error: Error) => void;
    world().nativeStopGate = new Promise<void>((_done, reject) => { fail = reject; });
    signIn(B);
    fail(new Error('native stop refused'));
    await drain();
    expect(slot()).toMatchObject({ activityId: ID, userId: A, isPaused: true });
    expect(world().taskRegistered).toBe(true);
    expect(world().mem.get('gps_owner_recording_boundary')).toBeDefined();
    world().nativeStopGate = null;
    await deliver(2);
    expect(world().taskRegistered).toBe(false);
    expect(aData()).toEqual(old);
    expect(world().mem.get('gps_owner_recording_boundary')).toBeUndefined();
  });

  test('native stop failure and process death after durable pause retain the shutdown note for headless retry', async () => {
    signIn(A);
    await new app.gps.GpsSyncManager('dev', A).startTracking(ID);
    world().online = false;
    await deliver(0);
    await deliver(1);
    const old = aData();
    let fail!: (error: Error) => void;
    world().nativeStopGate = new Promise<void>((_done, reject) => { fail = reject; });
    world().onRead = refuseTrackingReads;
    signIn(B);
    fail(new Error('native stop refused'));
    await drain();
    world().onRead = null;
    // A's PAUSED can now be saved, but native stop remains refused.
    expect(await app.gps.restoreRideTrackingAfterRelaunch(B)).toBeNull();
    expect(slot()).toMatchObject({ activityId: ID, userId: A, isPaused: true });
    expect(world().taskRegistered).toBe(true);
    expect(world().mem.get('gps_owner_recording_boundary')).toBeDefined();

    app.gps.stopGpsBackgroundSync();
    app = launch();
    world().nativeStopGate = null;
    await deliver(2);
    await drain();
    expect(world().taskRegistered).toBe(false);
    expect(aData()).toEqual(old);
    expect(world().mem.get('gps_owner_recording_boundary')).toBeUndefined();
  });

  test('explicit owner loss while encrypted storage is unavailable still stops native and later suspends the slot', async () => {
    signIn(A);
    await new app.gps.GpsSyncManager('dev', A).startTracking(ID);
    world().online = false;
    await deliver(0);
    await deliver(1);
    const old = aData();
    const encrypted = require('../../src/services/gpsEncryptedStorage') as typeof import('../../src/services/gpsEncryptedStorage');
    const sync = jest.spyOn(encrypted, 'getGpsStorage').mockReturnValue(null);
    const init = jest.spyOn(encrypted, 'initializeGpsStorage').mockResolvedValue(null);
    try {
      signIn(null);
      await drain();
      expect(init).toHaveBeenCalled();
      expect(world().taskRegistered).toBe(false);
      expect(slot()).toMatchObject({ activityId: ID, userId: A, isTracking: true });
      // No successful encrypted write is claimed while initialization returned null.
      expect(world().mem.get('gps_owner_recording_boundary')).toBeUndefined();
      expect(aData()).toEqual(old);
    } finally { sync.mockRestore(); init.mockRestore(); }
    signIn(A);
    expect(await app.gps.restoreRideTrackingAfterRelaunch(A)).toBe('paused');
    expect(aData()).toEqual(old);
    expect(world().taskRegistered).toBe(false);
  });

  test('first B login of fresh JS proves foreign A slot: native refusal leaves durable explicit-loss note for next process', async () => {
    signIn(A);
    await new app.gps.GpsSyncManager('dev', A).startTracking(ID);
    world().online = false;
    await deliver(0);
    await deliver(1);
    const old = aData();
    app.gps.stopGpsBackgroundSync();
    app = launch();
    expect(app.gps.getActiveGpsOwner()).toBeNull();
    let fail!: (error: Error) => void;
    world().nativeStopGate = new Promise<void>((_done, reject) => { fail = reject; });
    signIn(B);
    fail(new Error('native stop refused'));
    await drain();
    expect(slot()).toMatchObject({ activityId: ID, userId: A, isPaused: true });
    expect(world().taskRegistered).toBe(true);
    expect(JSON.parse(world().mem.get('gps_owner_recording_boundary')!)).toMatchObject({
      allowedOwner: B, explicitLoss: true,
    });
    app.gps.stopGpsBackgroundSync();
    app = launch();
    world().nativeStopGate = null;
    await deliver(2);
    await drain();
    expect(world().taskRegistered).toBe(false);
    expect(aData()).toEqual(old);
    expect(world().mem.get('gps_owner_recording_boundary')).toBeUndefined();
  });

  test('a temporary lock, same-account confirmation and true headless launch keep recording the same ride', async () => {
    signIn(A);
    const ride = new app.gps.GpsSyncManager('dev', A);
    await ride.startTracking(ID);
    world().online = false;
    await deliver(0);
    app.gps.lockGpsOwner();
    expect(app.gps.recordingRide()?.id).toBe(ID);
    await deliver(1);
    signIn(A);
    expect(app.gps.recordingRide()?.id).toBe(ID);
    const before = aData();
    app.gps.stopGpsBackgroundSync();
    app = launch();
    expect(app.gps.getActiveGpsOwner()).toBeNull();
    await deliver(2);
    expect(aData()).not.toEqual(before);
    expect(slot()).toMatchObject({ activityId: ID, userId: A, isTracking: true, isPaused: false });
  });
});
