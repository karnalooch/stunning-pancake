/* eslint-env jest */
/**
 * The real hooks the app mounts (useRideLifecycle + useAuthSession wired as in
 * AppRoot) on top of the real GPS pipeline and a fake device/server.
 * Covers: one account's ride must never be shown to / controlled by the next
 * account in the same launch, and the ride screen must not wait for recovery.
 */

import { KILLED as _KILLED, resetWorld, SEQ_BLOCK, withoutGaps, world } from '../services/support/gpsWorld';

void _KILLED;

// Every launch() re-requires the app; on a cold transform cache the first one is slow.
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
jest.mock('../../src/services/apiClient', () => {
  const base = require('../services/support/gpsWorld').factories.apiClient();
  const g = globalThis as unknown as { __expired?: (() => void) | null };
  return {
    ...base,
    setOnSessionExpired: (cb: (() => void) | null) => {
      // A cleanup of an unmounted earlier render must not unregister the live one.
      if (cb) g.__expired = cb;
    },
  };
});

// Tokens live "on the phone": they survive jest.resetModules() like the real keystore.
type Phone = { access: string | null; apiToken: string | null };
const phone = (): Phone => {
  const g = globalThis as unknown as { __phone?: Phone };
  if (!g.__phone) g.__phone = { access: null, apiToken: null };
  return g.__phone;
};
const USERS: Record<string, number> = { 'a@x.pl': 1, 'b@x.pl': 2 };
const userOfToken = (tok: string | null) => (tok ? Number(tok.split(':')[1]) : null);

jest.mock('../../src/services/authTokenStorage', () => ({
  authTokenStorage: {
    setTokens: async (access: string) => {
      (globalThis as unknown as { __phone: Phone }).__phone.access = access;
    },
    clearTokens: async () => {
      (globalThis as unknown as { __phone: Phone }).__phone.access = null;
    },
    getAccessToken: async () => (globalThis as unknown as { __phone: Phone }).__phone.access,
    setAccountId: async () => undefined,
  },
}));
jest.mock('../../src/services/api', () => {
  const ph = () => (globalThis as unknown as { __phone: Phone }).__phone;
  return {
    setAuthToken: (tok: string | null) => {
      ph().apiToken = tok;
      const { world: w } = require('../services/support/gpsWorld');
      w().tokenUser = tok ? Number(tok.split(':')[1]) : null;
    },
    AuthService: {
      login: async (email: string) => ({ access: `tok:${(globalThis as unknown as { __users: Record<string, number> }).__users[email]}` }),
      register: async () => ({}),
      getProfile: async () => {
        const g = globalThis as unknown as { __profileGate?: Promise<void> | null };
        if (g.__profileGate) await g.__profileGate;
        const id = Number((ph().apiToken ?? '').split(':')[1]);
        return { id, tenant_id: null, email: `u${id}` };
      },
    },
    ActivityService: {
      createSession: (body: Record<string, unknown>, handoff?: import('../../src/services/sessionDurability').SessionStartHandoff) =>
        require('../../src/services/sessionDurability').createSessionWithDurability(body, handoff),
    },
  };
});
jest.mock('../../src/services/BrandingService', () => ({ BrandingService: { fetch: jest.fn() } }));
jest.mock('../../src/services/socialAuth', () => ({ SocialAuthService: { parseCallbackUrl: () => null } }));
jest.mock('../../src/services/OfflineCacheService', () => ({ OfflineCacheService: { clear: jest.fn() } }));
jest.mock('../../src/services/PushNotificationService', () => ({
  registerDevicePushToken: () => Promise.resolve(),
}));
jest.mock('../../src/bootstrap/storage', () => ({
  isOnboardingCompleteForUser: () => true,
  isOnboardingCompleteGlobal: () => true,
  setOnboardingCompleteForUser: jest.fn(),
  setOnboardingCompleteGlobal: jest.fn(),
}));
jest.mock('../../src/game/progression', () => ({ recordRideComplete: jest.fn() }));
jest.mock('../../src/game/quests', () => ({ syncRideQuestProgress: jest.fn() }));
jest.mock('../../src/features/ride/controller/applyRideCompletionEffects', () => ({
  applyDurableRideCompletionEffects: jest.fn(),
}));
jest.mock('../../src/bootstrap/e2eGpsRecoveryHarness', () => ({
  runE2eGpsRecoveryHarnessIfEnabled: async () => undefined,
}));

// @legendapp/state/react resolves its own copy of React under pnpm; the state
// container itself (observable) is what the hook needs, so build it on this React.
jest.mock('@legendapp/state/react', () => ({
  useObservable: (init: unknown) => {
    const React = require('react') as typeof import('react');
    const { observable } = require('@legendapp/state') as typeof import('@legendapp/state');
    const ref = React.useRef<unknown>(null);
    if (!ref.current) ref.current = observable(init as object);
    return ref.current;
  },
}));

type Probe = {
  ride: ReturnType<typeof import('../../src/bootstrap/useRideLifecycle').useRideLifecycle>;
  auth: ReturnType<typeof import('../../src/bootstrap/useAuthSession').useAuthSession>;
  historyWaiting?: number[];
};

type Env = {
  probe: Probe;
  gps: typeof import('../../src/services/GpsSyncManager');
  svc: typeof import('../../src/services/rideSessionService');
  act: typeof import('react-test-renderer').act;
  unmount: () => void;
  /** Banners and start errors the hook pushed to the screen. */
  messages: string[];
  /** The banner that is on the screen now. */
  banner: { title: string | null };
};

const settle = async (env: Pick<Env, 'act'>, rounds = 40) => {
  await env.act(async () => {
    for (let i = 0; i < rounds; i += 1) await new Promise((r) => setImmediate(r));
  });
};

/** Start the app as on a fresh launch (module memory lost; store and keystore kept). */
async function launch(withHistory = false): Promise<Env> {
  jest.resetModules();
  (globalThis as unknown as { __users: Record<string, number> }).__users = USERS;
  world().taskHandler = null;
  /* eslint-disable @typescript-eslint/no-require-imports */
  const React = require('react') as typeof import('react');
  const TestRenderer = require('react-test-renderer') as typeof import('react-test-renderer');
  const { useRideLifecycle } = require('../../src/bootstrap/useRideLifecycle');
  const { useAuthSession } = require('../../src/bootstrap/useAuthSession');
  const { useWaitingRideList } = require('../../src/hooks/useWaitingRideList') as typeof import('../../src/hooks/useWaitingRideList');
  const gps = require('../../src/services/GpsSyncManager') as Env['gps'];
  const svc = require('../../src/services/rideSessionService') as Env['svc'];
  /* eslint-enable @typescript-eslint/no-require-imports */
  const probe = {} as Probe;
  const messages: string[] = [];
  const banner: Env['banner'] = { title: null };
  const options = {
    onEdgeMessage: (m: { title: string } | null) => {
      banner.title = m?.title ?? null;
      if (m) messages.push(m.title);
    },
    onStartRideError: (m: string | null) => void (m && messages.push(m)),
  };
  function HistoryProbe() {
    probe.historyWaiting = useWaitingRideList(() => undefined).map(({ id }) => id);
    return null;
  }
  function Harness() {
    const ride = useRideLifecycle(options);
    const auth = useAuthSession(ride.onUserSessionReady);
    probe.ride = ride;
    probe.auth = auth;
    return withHistory ? React.createElement(HistoryProbe) : null;
  }
  let renderer!: import('react-test-renderer').ReactTestRenderer;
  await TestRenderer.act(async () => {
    renderer = TestRenderer.create(React.createElement(Harness));
  });
  const env: Env = { probe, gps, svc, act: TestRenderer.act, unmount: () => renderer.unmount(), messages, banner };
  await settle(env);
  return env;
}

async function login(env: Env, email: string) {
  await env.act(async () => {
    env.probe.auth.auth.mode.set('login');
    env.probe.auth.auth.email.set(email);
    env.probe.auth.auth.password.set('pw');
  });
  await env.act(async () => {
    await env.probe.auth.handleAuth();
  });
  await settle(env);
}

async function logout(env: Env) {
  await env.act(async () => {
    await env.probe.auth.handleLogout();
  });
  await settle(env);
}

async function record(env: Env, n: number, startTs = 1_900_000_000_000) {
  await env.act(async () => {
    await world().taskHandler!({
      data: {
        locations: Array.from({ length: n }, (_, i) => ({
          coords: { latitude: 52 + i * 0.0003, longitude: 21, altitude: 100, speed: 3, accuracy: 5 },
          timestamp: startTs + i * 10_000,
        })),
      },
    });
    env.svc.getRideGpsManager(null).startStatsUpdates();
  });
}

function tracking() {
  const raw = world().mem.get('tracking_state');
  return raw ? (JSON.parse(raw) as { isTracking: boolean; isPaused?: boolean; activityId: number | null; userId: number | null }) : null;
}
function queued(): { activity_id: number; owner_user_id: number | null }[] {
  return JSON.parse(world().mem.get('pending_finalizations') ?? '[]');
}
const live = (env: Env) => {
  const r = env.probe.ride;
  return {
    isRecording: r.isRecording,
    ridePaused: r.ridePaused,
    distance: r.liveDistanceKm,
    coord: r.liveCoord,
    elapsed: r.liveElapsedS,
  };
};
const IDLE = { isRecording: false, ridePaused: false, distance: 0, coord: null, elapsed: 0 };

const stopBackground = (env: Env) => env.gps.stopGpsBackgroundSync();

// The 2 s heartbeat of the ride statistics (GpsSyncManager.startStatsUpdates) outlives a test that
// ends without STOP: it fired after the environment was gone ("Cannot log after tests are done").
const heartbeats: ReturnType<typeof setInterval>[] = [];
beforeEach(() => {
  const real = globalThis.setInterval;
  jest.spyOn(globalThis, 'setInterval').mockImplementation(((...args: Parameters<typeof setInterval>) => {
    const timer = real(...args);
    heartbeats.push(timer);
    return timer;
  }) as typeof setInterval);
});
afterEach(() => {
  world().gate = null;
  heartbeats.splice(0).forEach((timer) => clearInterval(timer));
  jest.mocked(globalThis.setInterval).mockRestore();
});

describe('account change without an app restart (real hooks)', () => {
  beforeEach(() => {
    resetWorld();
    (globalThis as unknown as { __phone?: Phone }).__phone = { access: null, apiToken: null };
    (globalThis as unknown as { __profileGate?: unknown }).__profileGate = null;
  });

  async function accountARides(env: Env) {
    await login(env, 'a@x.pl');
    await env.act(async () => {
      expect(await env.probe.ride.handleStartRide('BIKE')).toBe(true);
    });
    await record(env, 6);
    expect(env.probe.ride.isRecording).toBe(true);
    expect(env.probe.ride.liveDistanceKm).toBeGreaterThan(0);
  }

  test.each(['read', 'write'] as const)('actual GPS listener fails on %s: B History changes without remount and late points never enter A', async (fault) => {
    const env = await launch(true);
    try {
      await accountARides(env);
      const old = ['gps_buffer', 'gps_buffer_overflow', 'gps_outbox'].map((key) => world().mem.get(key));
      const own = tracking()!.activityId;
      world().mem.set('pending_finalizations', JSON.stringify([
        { activity_id: -501, owner_user_id: 1, distance_m: 5, attempts: 0 },
        { activity_id: -502, owner_user_id: 2, distance_m: 6, attempts: 0 },
      ]));
      // Re-render this mounted History queue under the same owner.
      await env.act(async () => { env.gps.lockGpsOwner(); env.gps.setActiveGpsOwner(1); });
      await settle(env);
      expect(env.probe.historyWaiting).toEqual([-501]);

      const refuse = (key: string) => {
        if (key === 'tracking_state') {
          world().onRead = null;
          world().onWrite = null;
          throw new Error('injected tracking state failure');
        }
      };
      if (fault === 'read') world().onRead = refuse;
      else world().onWrite = refuse;
      await env.act(async () => env.gps.setActiveGpsOwner(2));
      await settle(env);
      expect(env.probe.historyWaiting).toEqual([-502]);
      expect(tracking()).toMatchObject({ activityId: own, userId: 1, isTracking: true });
      const fenced = env.gps.recordingRide();
      // This is the actual Android callback after the failed switch, not a fake subscriber.
      await record(env, 2, 1_900_001_000_000);
      expect(['gps_buffer', 'gps_buffer_overflow', 'gps_outbox'].map((key) => world().mem.get(key))).toEqual(old);
      expect(fenced).toBeNull();
      expect(tracking()).toMatchObject({ activityId: own, userId: 1, isTracking: false, isPaused: true });
      expect(env.probe.historyWaiting).toEqual([-502]);
    } finally {
      world().onRead = null;
      world().onWrite = null;
      stopBackground(env);
      env.unmount();
    }
  });

  test('logout then another account: nothing of the first ride is shown, and it cannot be controlled', async () => {
    const env = await launch();
    await accountARides(env);
    const aActivity = tracking()!.activityId!;
    const shownToA = live(env);

    await logout(env);
    expect(live(env)).toEqual(IDLE);

    await login(env, 'b@x.pl');
    expect(live(env)).toEqual(IDLE);

    // Everything B can press, through the hook and straight at the service.
    await env.act(async () => {
      await env.probe.ride.pause();
      await env.probe.ride.resume();
      await env.svc.resumeRideSession(2);
      await env.svc.pauseRideSession(2);
    });
    expect(tracking()).toMatchObject({ activityId: aActivity, userId: 1, isTracking: false, isPaused: true });
    const startsBefore = world().locationStarts;
    await env.act(async () => {
      await env.svc.resumeRideSession(2);
    });
    expect(world().locationStarts).toBe(startsBefore);

    await env.act(async () => {
      await env.svc.stopRideSession(2);
      await env.probe.ride.handleStopRide();
    });
    expect(queued().some((e) => e.activity_id === aActivity)).toBe(false);
    expect(world().finalizeCalls).not.toContain(aActivity);
    expect(tracking()).toMatchObject({ activityId: aActivity, userId: 1, isPaused: true });

    // A comes back: the ride is there, paused, with the same distance.
    await logout(env);
    await login(env, 'a@x.pl');
    expect(env.probe.ride.isRecording).toBe(true);
    expect(env.probe.ride.ridePaused).toBe(true);
    expect(env.probe.ride.liveDistanceKm).toBeCloseTo(shownToA.distance, 6);
    stopBackground(env);
    env.unmount();
  });

  test('START while the app restarts into a fix: says so, no ride anywhere; later it works (#560)', async () => {
    const env = await launch();
    await login(env, 'a@x.pl');
    /* eslint-disable-next-line @typescript-eslint/no-require-imports */
    const actions = require('../../src/services/rideActions') as typeof import('../../src/services/rideActions');
    actions.setAppRestarting(true);
    await env.act(async () => {
      expect(await env.probe.ride.handleStartRide('BIKE')).toBe(false);
    });
    expect(env.messages).toEqual(['Uruchamiam aplikację ponownie…']);
    expect(tracking()?.activityId ?? null).toBeNull();
    expect(world().locationStarts).toBe(0);
    actions.setAppRestarting(false);
    await env.act(async () => {
      expect(await env.probe.ride.handleStartRide('BIKE')).toBe(true);
    });
    expect(env.probe.ride.isRecording).toBe(true);
    stopBackground(env);
    env.unmount();
  });

  test('session expiry then another account: same isolation, and the new token never meets the old owner', async () => {
    const env = await launch();
    await accountARides(env);
    const aActivity = tracking()!.activityId!;
    // Legacy data nobody owns; the server says it is B's.
    world().mem.set('gps_buffer_schema', '2');
    world().mem.set('gps_outbox', JSON.stringify([
      { client_batch_id: 'legacy-b', points: [], created_at: 1, attempts: 0, state: 'pending', activity_id: 3001 },
    ]));
    world().serverOwners.set(3001, 2);

    await env.act(async () => {
      (globalThis as unknown as { __expired: () => void }).__expired();
    });
    await settle(env);
    expect(env.probe.auth.auth.isAuthenticated.get()).toBe(false);
    expect(live(env)).toEqual(IDLE);

    // B logs in; while the profile request is slow, B's token is already in use.
    let release!: () => void;
    (globalThis as unknown as { __profileGate: Promise<void> }).__profileGate = new Promise<void>((r) => {
      release = r;
    });
    await env.act(async () => {
      env.probe.auth.auth.mode.set('login');
      env.probe.auth.auth.email.set('b@x.pl');
      env.probe.auth.auth.password.set('pw');
    });
    let logging!: Promise<void>;
    await env.act(async () => {
      logging = env.probe.auth.handleAuth();
      await new Promise((r) => setImmediate(r));
    });
    expect(world().tokenUser).toBe(2);
    // A claim attempt right now must not run as A with B's token.
    await env.act(async () => {
      await env.gps.runManualGpsRecovery();
    });
    expect(env.gps.getActiveGpsOwner()).toBe(null);
    expect(world().gets).toEqual([]);
    release();
    await env.act(async () => {
      await logging;
    });
    await settle(env);
    expect(live(env)).toEqual(IDLE);
    expect(tracking()).toMatchObject({ activityId: aActivity, userId: 1 });
    stopBackground(env);
    env.unmount();
  });
});

describe('ride screen does not wait for recovery (real hooks)', () => {
  beforeEach(() => {
    resetWorld();
    (globalThis as unknown as { __phone?: Phone }).__phone = { access: null, apiToken: null };
    (globalThis as unknown as { __profileGate?: unknown }).__profileGate = null;
  });

  test('restart in the middle of a ride with a dead network: the ride screen is there at once, and STOP/pause work', async () => {
    let env = await launch();
    await login(env, 'a@x.pl');
    await env.act(async () => {
      await env.probe.ride.handleStartRide('BIKE');
    });
    await record(env, 5);
    const activity = tracking()!.activityId!;
    stopBackground(env);
    env.unmount();

    // Phone restarted; telemetry hangs.
    const w = world();
    let open!: () => void;
    w.gate = new Promise<void>((r) => {
      open = r;
    });
    env = await launch();
    expect(env.probe.auth.auth.isAuthenticated.get()).toBe(true);
    expect(env.probe.auth.auth.isLoading.get()).toBe(false);
    expect(env.probe.ride.isRecording).toBe(true);

    await env.act(async () => {
      expect(await env.probe.ride.pause()).toBe(true);
    });
    expect(env.probe.ride.ridePaused).toBe(true);
    expect(tracking()).toMatchObject({ activityId: activity, isPaused: true });

    // The network comes back: STOP and the background recovery meet; nothing is doubled or lost.
    let stopping!: Promise<unknown>;
    await env.act(async () => {
      stopping = env.probe.ride.handleStopRide();
      await new Promise((r) => setImmediate(r));
    });
    open();
    w.gate = null;
    await env.act(async () => {
      await stopping;
    });
    await settle(env, 80);
    const seqs = w.batches.filter((b) => b.activityId === activity).flatMap((b) => b.seqs).sort((a, b) => a - b);
    expect(seqs).toEqual([...new Set(seqs)]);
    expect(seqs.length).toBeGreaterThan(0);
    expect(withoutGaps(seqs)).toBe(true);
    // The server's finalize is idempotent per ride: it is finalized once, completely, and the queue is empty.
    expect(w.finalized.has(activity)).toBe(true);
    expect(queued()).toEqual([]);
    stopBackground(env);
    env.unmount();
  });

  test('a recovery still running when the account changes sends nothing for the next account', async () => {
    let env = await launch();
    await login(env, 'a@x.pl');
    await env.act(async () => {
      await env.probe.ride.handleStartRide('BIKE');
    });
    await record(env, 4);
    stopBackground(env);
    env.unmount();

    const w = world();
    let open!: () => void;
    w.gate = new Promise<void>((r) => {
      open = r;
    });
    env = await launch();
    expect(env.probe.auth.auth.isLoading.get()).toBe(false);
    const before = w.batches.length;
    await logout(env);
    await login(env, 'b@x.pl');
    open();
    w.gate = null;
    await settle(env, 80);
    // Whatever left the phone left under A's own context, never mixing rides.
    expect(w.batches.every((b) => b.pointActivityIds.every((i) => i === b.activityId))).toBe(true);
    expect(w.batches.length).toBeLessThanOrEqual(before + 1);
    expect(live(env)).toEqual(IDLE);
    stopBackground(env);
    env.unmount();
  });
});

type Pt = { user_id: number | null; activity_id: number | null; seq: number };
/** Every distinct point that is on the phone or already at the server. */
function pointsOf(activity: number): Pt[] {
  const w = world();
  const out = new Map<number, Pt>();
  const add = (p: Pt) => p.activity_id === activity && out.set(p.seq, p);
  (JSON.parse(w.mem.get('gps_buffer') ?? '[]') as Pt[]).forEach(add);
  (JSON.parse(w.mem.get('gps_outbox') ?? '[]') as { points: Pt[] }[]).forEach((e) => e.points.forEach(add));
  for (const b of w.batches) {
    if (b.activityId === activity) {
      b.seqs.forEach((seq) => out.has(seq) || out.set(seq, { user_id: null, activity_id: activity, seq }));
    }
  }
  return [...out.values()].sort((a, b) => a.seq - b.seq);
}
const seqsOf = (activity: number) => pointsOf(activity).map((p) => p.seq);
/** Numbers inside their blocks: a block begins after each restart of the app (#542). */
const placesOf = (activity: number) => seqsOf(activity).map((seq) => seq % SEQ_BLOCK);
const upTo = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

function gate(): { wait: Promise<void>; open: () => void } {
  let open!: () => void;
  const wait = new Promise<void>((r) => {
    open = r;
  });
  return { wait, open };
}

const expire = async (env: Env) => {
  await env.act(async () => {
    (globalThis as unknown as { __expired: () => void }).__expired();
  });
  await settle(env);
};
/** Press a button whose result arrives later. */
async function press<T>(env: Env, action: () => Promise<T>): Promise<{ done: Promise<T> }> {
  let done!: Promise<T>;
  await env.act(async () => {
    done = action();
    for (let i = 0; i < 20; i += 1) await new Promise((r) => setImmediate(r));
  });
  return { done };
}
const start = async (env: Env) => {
  await env.act(async () => {
    expect(await env.probe.ride.handleStartRide('BIKE')).toBe(true);
  });
};
const completionEffects = () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('../../src/features/ride/controller/applyRideCompletionEffects')
    .applyDurableRideCompletionEffects as jest.Mock;
const T1 = 1_900_000_100_000;
const T2 = 1_900_000_200_000;

describe('review round 5: whoever awaited may only touch their own ride and screen (real hooks)', () => {
  let env: Env;
  beforeEach(async () => {
    resetWorld();
    (globalThis as unknown as { __phone?: Phone }).__phone = { access: null, apiToken: null };
    (globalThis as unknown as { __profileGate?: unknown }).__profileGate = null;
    env = await launch();
    completionEffects().mockClear();
  });
  afterEach(() => {
    stopBackground(env);
    env.unmount();
  });

  async function aRides(n = 5): Promise<number> {
    await login(env, 'a@x.pl');
    await start(env);
    await record(env, n);
    return tracking()!.activityId!;
  }
  async function restart() {
    stopBackground(env);
    env.unmount();
    env = await launch();
  }

  // ---- A ----
  test('A: the session expires during a ride: recording goes on, the same account finds the ride active', async () => {
    const ride = await aRides(5);
    await expire(env);
    expect(live(env)).toEqual(IDLE);
    await record(env, 5, T1);
    expect(seqsOf(ride)).toEqual(upTo(10));
    expect(pointsOf(ride).every((p) => p.user_id === 1)).toBe(true);
    expect(live(env)).toEqual(IDLE); // the screen stays closed while nobody is signed in
    // Nothing leaves the phone meanwhile, and nobody can pause the ride.
    await env.act(async () => {
      await env.gps.runManualGpsRecovery();
      expect(await env.svc.pauseRideSession(1)).toBe(false);
    });
    expect(world().batches).toEqual([]);
    expect(tracking()).toMatchObject({ activityId: ride, isTracking: true });

    await login(env, 'a@x.pl');
    expect(env.probe.ride.isRecording).toBe(true);
    expect(env.probe.ride.ridePaused).toBe(false);
    await record(env, 2, T2);
    await env.act(async () => {
      await env.probe.ride.handleStopRide();
    });
    await settle(env);
    expect(seqsOf(ride)).toEqual(upTo(12));
    expect(world().finalized.has(ride)).toBe(true);
  });

  test('A: after an expiry ANOTHER account signing in does pause the ride', async () => {
    const ride = await aRides(5);
    await expire(env);
    await login(env, 'b@x.pl');
    await record(env, 3, T1);
    expect(seqsOf(ride)).toEqual(upTo(5));
    expect(tracking()).toMatchObject({ activityId: ride, userId: 1, isTracking: false, isPaused: true });
    expect(world().locationStops).toBeGreaterThan(0);
  });

  test('A: signing in again to the same account without an expiry does not pause the ride', async () => {
    const ride = await aRides(5);
    const g = gate();
    (globalThis as unknown as { __profileGate: Promise<void> }).__profileGate = g.wait;
    await env.act(async () => {
      env.probe.auth.auth.mode.set('login');
      env.probe.auth.auth.email.set('a@x.pl');
      env.probe.auth.auth.password.set('pw');
    });
    const logging = await press(env, () => env.probe.auth.handleAuth());
    await record(env, 5, T1);
    g.open();
    await env.act(async () => {
      await logging.done;
    });
    await settle(env);
    expect(seqsOf(ride)).toEqual(upTo(10));
    expect(env.probe.ride.isRecording).toBe(true);
    expect(env.probe.ride.ridePaused).toBe(false);
  });

  test('A: a restart whose profile request fails (no coverage) does not pause the ride', async () => {
    const ride = await aRides(5);
    const failing = Promise.reject(new Error('no coverage'));
    failing.catch(() => undefined);
    (globalThis as unknown as { __profileGate: Promise<void> }).__profileGate = failing;
    await restart();
    (globalThis as unknown as { __profileGate: unknown }).__profileGate = null;
    expect(env.probe.auth.auth.isAuthenticated.get()).toBe(false);
    await record(env, 5, T1);
    expect(placesOf(ride)).toEqual([...upTo(5), ...upTo(5)]);
    await login(env, 'a@x.pl');
    expect(env.probe.ride.isRecording).toBe(true);
    expect(env.probe.ride.ridePaused).toBe(false);
  });

  // Only a refusal by the refresh endpoint ends a session (#456).
  test('a launch without coverage keeps the stored tokens: the next launch is signed in', async () => {
    await login(env, 'a@x.pl');
    const failing = Promise.reject(new Error('no coverage'));
    failing.catch(() => undefined);
    (globalThis as unknown as { __profileGate: Promise<void> }).__profileGate = failing;
    await restart();
    (globalThis as unknown as { __profileGate: unknown }).__profileGate = null;
    expect(env.probe.auth.auth.isAuthenticated.get()).toBe(false);
    expect(phone()).toEqual({ access: 'tok:1', apiToken: null });
    await restart();
    expect(env.probe.auth.auth.isAuthenticated.get()).toBe(true);
    expect(env.gps.getActiveGpsOwner()).toBe(1);
  });

  // Mutation: the owner must be cleared as soon as new credentials are in use.
  test('A: while new credentials are being checked the previous account owns nothing', async () => {
    await login(env, 'a@x.pl');
    world().mem.set('gps_buffer_schema', '2');
    world().mem.set('gps_outbox', JSON.stringify([
      { client_batch_id: 'legacy-b', points: [], created_at: 1, attempts: 0, state: 'pending', activity_id: 3001 },
    ]));
    world().serverOwners.set(3001, 2);
    const g = gate();
    (globalThis as unknown as { __profileGate: Promise<void> }).__profileGate = g.wait;
    await env.act(async () => {
      env.probe.auth.auth.mode.set('login');
      env.probe.auth.auth.email.set('b@x.pl');
      env.probe.auth.auth.password.set('pw');
    });
    const logging = await press(env, () => env.probe.auth.handleAuth());
    expect(world().tokenUser).toBe(2);
    expect(env.gps.getActiveGpsOwner()).toBeNull();
    await env.act(async () => {
      await env.gps.runManualGpsRecovery();
    });
    expect(world().gets).toEqual([]);
    expect(JSON.parse(world().mem.get('gps_outbox')!)[0].owner_user_id ?? null).toBeNull();
    g.open();
    await env.act(async () => {
      await logging.done;
    });
  });

  test('A: the session expires while GPS is starting: the ride records, the closed screen stays closed', async () => {
    await login(env, 'a@x.pl');
    const g = gate();
    world().nativeStartGate = g.wait;
    const starting = await press(env, () => env.probe.ride.handleStartRide('BIKE'));
    await expire(env);
    world().nativeStartGate = null;
    g.open();
    await env.act(async () => {
      expect(await starting.done).toBe(false);
    });
    expect(live(env)).toEqual(IDLE);
    await record(env, 3);
    expect(seqsOf(502)).toEqual(upTo(3));
  });

  // ---- B ----
  test('B: the tail of STOP leaves the next ride of the same account alone', async () => {
    const first = await aRides(4);
    const g = gate();
    const w = world();
    let requested = false;
    w.onFinalizeRequest = () => {
      requested = true;
      w.gate = g.wait; // points are delivered, only the confirmation is slow
    };
    const stopping = await press(env, () => env.probe.ride.handleStopRide());
    expect(requested).toBe(true);
    w.onFinalizeRequest = null;
    w.gate = null;
    w.nextSessionId = 503;
    await start(env);
    await record(env, 3, T1);
    g.open();
    await env.act(async () => {
      await stopping.done;
    });
    await settle(env);
    expect(w.finalized.has(first)).toBe(true);
    expect(tracking()).toMatchObject({ activityId: 503, isTracking: true });
    expect(env.probe.ride.isRecording).toBe(true);
    await record(env, 2, T2);
    expect(seqsOf(503)).toEqual(upTo(5));
  });

  test('B: the tail of STOP of account A leaves the ride of account B alone', async () => {
    const rideA = await aRides(9);
    const distanceA = JSON.parse(world().mem.get('current_stats')!).distanceM as number;
    const g = gate();
    world().gate = g.wait;
    const stopping = await press(env, () => env.probe.ride.handleStopRide());
    await logout(env);
    await login(env, 'b@x.pl');
    world().nextSessionId = 503;
    await start(env);
    await record(env, 3, T1);
    world().gate = null;
    g.open();
    await env.act(async () => {
      await stopping.done;
    });
    await settle(env, 80);

    expect(tracking()).toMatchObject({ activityId: 503, userId: 2, isTracking: true });
    expect(env.probe.ride.isRecording).toBe(true);
    expect(env.probe.ride.liveDistanceKm).toBeGreaterThan(0);
    await record(env, 2, T2);
    const distanceB = JSON.parse(world().mem.get('current_stats')!).distanceM as number;
    expect(distanceB).not.toBeCloseTo(distanceA, 0);
    expect(seqsOf(503)).toEqual(upTo(5));
    expect(JSON.parse(world().mem.get('pending_finalizations')!)).toEqual([
      expect.objectContaining({ activity_id: rideA, owner_user_id: 1, distance_m: distanceA }),
    ]);
    await env.act(async () => {
      await env.probe.ride.handleStopRide();
    });
    expect(world().finalized.get(503)?.distance).toBeCloseTo(distanceB, 6);
    await logout(env);
    await login(env, 'a@x.pl');
    await settle(env, 80);
    expect(world().finalized.get(rideA)?.distance).toBeCloseTo(distanceA, 6);
    expect(queued()).toEqual([]);
  });

  // ---- C ----
  test('C: a ride A started is created only after B signed in: nothing records, the ride is left to A', async () => {
    await login(env, 'a@x.pl');
    const g = gate();
    world().onSessionCreate = () => g.wait;
    const starting = await press(env, () => env.probe.ride.handleStartRide('BIKE'));
    await logout(env);
    await login(env, 'b@x.pl');
    g.open();
    world().onSessionCreate = null;
    await env.act(async () => {
      expect(await starting.done).toBe(false);
    });
    await settle(env);
    expect(env.messages).toEqual([]); // A's failed start is not B's error
    expect(world().locationStarts).toBe(0);
    expect(tracking()?.isTracking ?? false).toBe(false);
    expect(live(env)).toEqual(IDLE);
    await record(env, 3);
    expect(seqsOf(502)).toEqual([]);
    expect(queued()).toEqual([expect.objectContaining({ activity_id: 502, owner_user_id: 1 })]);

    // B's own ride is B's, and STOP silences the GPS.
    world().nextSessionId = 503;
    await start(env);
    await record(env, 3, T1);
    expect(pointsOf(503).map((p) => p.user_id)).toEqual([2, 2, 2]);
    await env.act(async () => {
      await env.probe.ride.handleStopRide();
    });
    expect(world().events.filter((e) => e.startsWith('gps:')).pop()).toBe('gps:off');
  });

  test.each(['permissionGate', 'nativeStartGate'] as const)(
    'C: the account changes while start waits for the phone (%s): GPS does not keep running',
    async (slow) => {
      await login(env, 'a@x.pl');
      const g = gate();
      world()[slow] = g.wait;
      const starting = await press(env, () => env.probe.ride.handleStartRide('BIKE'));
      await logout(env);
      await login(env, 'b@x.pl');
      g.open();
      world()[slow] = null;
      await env.act(async () => {
        expect(await starting.done).toBe(false);
      });
      await settle(env);
      expect(world().events.filter((e) => e.startsWith('gps:')).pop() ?? 'gps:off').toBe('gps:off');
      expect(tracking()?.isTracking ?? false).toBe(false);
      expect(live(env)).toEqual(IDLE);
      await record(env, 3);
      expect(seqsOf(502)).toEqual([]);
      await logout(env);
      await login(env, 'a@x.pl');
      if (slow === 'permissionGate') {
        // Asked before the ride is created: there is nothing to leave behind.
        expect(world().sessionCreateAttempts).toBe(0);
        expect(queued()).toEqual([]);
        return;
      }
      // Still A's: either queued to be closed or waiting as a paused ride.
      expect(queued().some((e) => e.activity_id === 502) || tracking()?.activityId === 502).toBe(true);
    },
  );

  test('C: STOP always silences a working GPS, whoever the recorded ride belongs to', async () => {
    const ride = await aRides(3);
    await expire(env);
    const stops = world().locationStops;
    await env.act(async () => {
      await env.svc.stopRideSession(2);
    });
    expect(world().locationStops).toBeGreaterThan(stops);
    expect(tracking()).toMatchObject({ activityId: ride, userId: 1, isTracking: false, isPaused: true });
    expect(queued()).toEqual([]);
  });

  // ---- D ----
  test('D: after A finished a ride and signed out, B sees none of it - also after a restart', async () => {
    await aRides(6);
    await env.act(async () => {
      await env.probe.ride.handleStopRide();
    });
    expect(env.probe.ride.rideFinishState?.kind).toBe('durable-success');
    await logout(env);
    await login(env, 'b@x.pl');
    expect(live(env)).toEqual(IDLE);
    expect(env.probe.ride.rideFinishState).toBeNull();
    await restart();
    await env.act(async () => env.svc.getRideGpsManager(null).startStatsUpdates());
    expect(env.gps.getActiveGpsOwner()).toBe(2);
    expect(live(env)).toEqual(IDLE);
    // A start that fails takes the slot over for B, but not A's numbers in it.
    world().locationDenied = true;
    await env.act(async () => {
      expect(await env.probe.ride.handleStartRide('BIKE')).toBe(false);
      env.svc.getRideGpsManager(null).startStatsUpdates();
    });
    expect(live(env)).toEqual(IDLE);
  });

  test('D: STOP of A completes after B signed in: no summary, no completion effects for B', async () => {
    await aRides(6);
    const g = gate();
    world().gate = g.wait;
    const stopping = await press(env, () => env.probe.ride.handleStopRide());
    await logout(env);
    await login(env, 'b@x.pl');
    world().gate = null;
    g.open();
    await env.act(async () => {
      expect(await stopping.done).toEqual({ navigated: false });
    });
    await settle(env, 80);
    expect(env.probe.ride.rideFinishState).toBeNull();
    expect(completionEffects()).not.toHaveBeenCalled();
    expect(live(env)).toEqual(IDLE);
  });

  test('D: pause of A completes after B signed in: the screen of B does not change', async () => {
    await aRides(4);
    const g = gate();
    world().nativeStopGate = g.wait;
    const pausing = await press(env, () => env.probe.ride.pause());
    await logout(env);
    await login(env, 'b@x.pl');
    world().nativeStopGate = null;
    g.open();
    await env.act(async () => {
      expect(await pausing.done).toBe(false);
    });
    expect(live(env)).toEqual(IDLE);
  });

  test('D: resume of A completes while B has a paused ride: B stays paused and GPS stays off', async () => {
    await aRides(4);
    await env.act(async () => {
      await env.probe.ride.pause();
    });
    const g = gate();
    world().hasStartedGate = g.wait;
    const resuming = await press(env, () => env.probe.ride.resume());
    world().hasStartedGate = null;
    await logout(env);
    await login(env, 'b@x.pl');
    world().nextSessionId = 503;
    await start(env);
    await record(env, 3, T1);
    await env.act(async () => {
      expect(await env.probe.ride.pause()).toBe(true);
    });
    g.open();
    await env.act(async () => {
      expect(await resuming.done).toBe(false);
    });
    expect(env.messages).toEqual([]); // no "resume failed" banner for B
    expect(env.probe.ride.ridePaused).toBe(true);
    expect(tracking()).toMatchObject({ activityId: 503, userId: 2, isPaused: true });
    expect(world().events.filter((e) => e.startsWith('gps:')).pop()).toBe('gps:off');
  });

  // ---- STOP ends a ride at most once (#473) ----
  test('two quick STOPs: one end, one message, one set of rewards', async () => {
    await aRides(6);
    const g = gate();
    world().gate = g.wait;
    const first = await press(env, () => env.probe.ride.handleStopRide());
    const second = await press(env, () => env.probe.ride.handleStopRide());
    world().gate = null;
    g.open();
    await env.act(async () => {
      expect(await Promise.all([first.done, second.done])).toEqual([{ navigated: false }, { navigated: false }]);
    });
    await settle(env, 80);
    expect(env.probe.ride.rideFinishState?.kind).toBe('durable-success');
    expect(completionEffects()).toHaveBeenCalledTimes(1);
    expect(env.messages).toHaveLength(1);
    expect(world().finalizeCalls).toEqual([502]);
  });

  test('a STOP that failed does not block the next one', async () => {
    await aRides(6);
    const stop = jest.spyOn(env.gps.GpsSyncManager.prototype, 'stopTracking').mockRejectedValueOnce(new Error('storage'));
    await env.act(async () => void (await env.probe.ride.handleStopRide()));
    await env.act(async () => void (await env.probe.ride.handleStopRide()));
    expect(stop).toHaveBeenCalledTimes(2);
    expect(world().finalized.has(502)).toBe(true);
    expect(env.probe.ride.rideFinishState?.kind).toBe('durable-success');
    expect(env.probe.ride.isRecording).toBe(false);
  });

  // ---- a STOP that failed leaves the ride on the screen (PR #482 review) ----
  test.each([
    ['riding', 6, false],
    ['paused', 6, true],
    ['before the first metres', 0, false],
  ])('STOP failed before it was recorded (%s): the ride stays on the screen', async (_name, points, paused) => {
    await aRides(points);
    if (paused) await env.act(async () => void (await env.probe.ride.pause()));
    const before = live(env);
    jest.spyOn(env.gps.GpsSyncManager.prototype, 'stopTracking').mockRejectedValueOnce(new Error('storage'));
    let result: unknown;
    await env.act(async () => {
      result = await env.probe.ride.handleStopRide();
    });
    expect(result).toEqual({ navigated: false });
    expect(tracking()).toMatchObject({ activityId: 502, isTracking: !paused, isPaused: paused });
    expect(live(env)).toEqual(before);
    expect(env.probe.ride).toMatchObject({ isRecording: true, ridePaused: paused, rideStopping: false });
    expect(env.probe.ride.rideFinishState).toBeNull(); // no summary of a ride that goes on
    expect(env.messages).toHaveLength(1);
    expect(completionEffects()).not.toHaveBeenCalled();
    // The same screen still works: the ride can be ended now.
    await env.act(async () => void (await env.probe.ride.handleStopRide()));
    expect(env.probe.ride.isRecording).toBe(false);
    expect(tracking()?.isTracking).toBe(false);
  });

  test('STOP failed after the ride was closed on the phone: nothing is recorded, so no ride on the screen', async () => {
    await aRides(6);
    const stop = env.gps.GpsSyncManager.prototype.stopTracking;
    jest.spyOn(env.gps.GpsSyncManager.prototype, 'stopTracking').mockImplementationOnce(async function (
      this: InstanceType<typeof env.gps.GpsSyncManager>,
    ) {
      await stop.call(this);
      throw new Error('late');
    });
    await env.act(async () => void (await env.probe.ride.handleStopRide()));
    expect(env.probe.ride.isRecording).toBe(false);
    expect(env.probe.ride.rideFinishState?.kind).toBe('recovery-required');
  });

  test('the screen knows that the ride is being ended, from the press to the result', async () => {
    await aRides(6);
    expect(env.probe.ride.rideStopping).toBe(false);
    const g = gate();
    world().gate = g.wait;
    const stopping = await press(env, () => env.probe.ride.handleStopRide());
    expect(env.probe.ride).toMatchObject({ isRecording: true, rideStopping: true });
    world().gate = null;
    g.open();
    await env.act(async () => void (await stopping.done));
    expect(env.probe.ride).toMatchObject({ isRecording: false, rideStopping: false });
  });

  test.each([
    ['the session expires', () => expire(env)],
    ['sign-out', () => logout(env)],
  ])('the message about a ride goes away with its account: %s', async (_name, leave) => {
    await aRides(6);
    await env.act(async () => void (await env.probe.ride.handleStopRide()));
    expect(env.banner.title).not.toBeNull();
    await leave();
    expect(env.banner.title).toBeNull();
    await login(env, 'b@x.pl');
    expect(env.banner.title).toBeNull();
  });

  test('the ending of A does not block the buttons of B', async () => {
    await aRides(6);
    const g = gate();
    world().gate = g.wait;
    const stopping = await press(env, () => env.probe.ride.handleStopRide());
    await logout(env);
    expect(env.probe.ride.rideStopping).toBe(false);
    world().gate = null;
    g.open();
    await env.act(async () => void (await stopping.done));
  });

  test('STOP of the next ride is not taken for the one still being sent', async () => {
    await aRides(6);
    const g = gate();
    world().gate = g.wait;
    const first = await press(env, () => env.probe.ride.handleStopRide());
    world().nextSessionId = 503;
    await start(env);
    await record(env, 3, T1);
    const second = await press(env, () => env.probe.ride.handleStopRide());
    expect(tracking()).toMatchObject({ activityId: 503, isTracking: false });
    world().gate = null;
    g.open();
    await env.act(async () => void (await Promise.all([first.done, second.done])));
    await settle(env, 80);
    expect([...world().finalized.keys()].sort()).toEqual([502, 503]);
  });

  /** Recovery turns an intent into a ride only when something was recorded for it. */
  const recordedWithoutId = (...owners: number[]) => {
    world().mem.set('gps_ingest_pause_until', String(Date.now() + 600_000)); // they are not sent before that
    world().mem.set('gps_buffer_schema', '2');
    world().mem.set('gps_buffer', JSON.stringify(owners.map((user_id) => ({
      device_id: 'dev', user_id, activity_id: null, lat: 52, lon: 21, altitude_m: 0, speed_ms: 3,
      accuracy_m: 5, timestamp: 1_900_000_000 + user_id, seq: 1, idempotency_key: `na:${1_900_000_000 + user_id}:1`,
    }))));
  };

  // ---- E ----
  test('E: recovery and a start share one session create; a late failure of recovery does not revive the intent', async () => {
    world().idPerStartTime = new Map();
    await login(env, 'a@x.pl');
    world().sessionCreateFails = true;
    await env.act(async () => {
      expect(await env.probe.ride.handleStartRide('BIKE')).toBe(false);
    });
    world().sessionCreateFails = false;
    recordedWithoutId(1);
    const g = gate();
    const recoveryCall = world().sessionCreateAttempts + 1;
    world().onSessionCreate = async (n) => {
      if (n !== recoveryCall) return;
      await g.wait;
      throw new Error('timeout');
    };
    await restart(); // recovery now waits for the create
    expect(world().sessionCreateAttempts).toBe(recoveryCall);
    await start(env);
    const first = tracking()!.activityId!;
    await record(env, 3);
    g.open();
    await settle(env);
    expect(world().mem.get('pending_sessions')).toBeUndefined();
    await env.act(async () => {
      await env.probe.ride.handleStopRide();
    });
    await settle(env);
    await start(env);
    expect(tracking()!.activityId).not.toBe(first);
  });

  // ---- mutations of the epoch checks in useRideLifecycle ----
  test('a ride restored after the session expired is not put on the closed screen', async () => {
    await aRides(3);
    const g = gate();
    world().hasStartedGate = g.wait;
    await restart(); // restoring the ride waits for the native side
    expect(env.gps.getActiveGpsOwner()).toBe(1);
    await expire(env);
    world().hasStartedGate = null;
    g.open();
    await settle(env);
    expect(live(env)).toEqual(IDLE);
    expect(tracking()).toMatchObject({ isTracking: true }); // still recording (blocker A)
  });

  test('a late recovery of A decides nothing on the screen of B', async () => {
    const intent = (owner: number) => ({
      type: 'BIKE', start_time: `2026-12-18T0${owner}:00:00.000Z`, created_at: owner, attempts: 0, owner_user_id: owner,
    });
    world().mem.set('pending_sessions', JSON.stringify([intent(1), intent(2)]));
    recordedWithoutId(1, 2);
    world().mem.set('pending_finalizations', JSON.stringify([
      { activity_id: 900, distance_m: 5, attempts: 0, owner_user_id: 2 },
    ]));
    const a = gate();
    const b = gate();
    world().onSessionCreate = (n) => (n === 1 ? a.wait : b.wait);
    await login(env, 'a@x.pl');
    await logout(env);
    await login(env, 'b@x.pl');
    expect(world().sessionCreateAttempts).toBe(2);
    a.open();
    await settle(env);
    // B's own recovery has not answered yet; A's answer must not stand in for it.
    expect(env.probe.ride.rideFinishState).toBeNull();
    b.open();
    await settle(env, 80);
    expect(env.probe.ride.rideFinishState?.kind).toBe('recovery-required');
  });

  test('a recovery that outlives a whole ride does not replace its summary', async () => {
    world().mem.set('pending_sessions', JSON.stringify([
      { type: 'BIKE', start_time: '2026-12-18T01:00:00.000Z', created_at: 1, attempts: 0, owner_user_id: 1 },
    ]));
    recordedWithoutId(1);
    const g = gate();
    world().onSessionCreate = (n) => (n === 1 ? g.wait : undefined);
    await login(env, 'a@x.pl');
    await start(env);
    await record(env, 3);
    world().finalizeFailures = 1000;
    await env.act(async () => {
      await env.probe.ride.handleStopRide();
    });
    expect(env.probe.ride.rideFinishState?.kind).toBe('pending-finalization');
    g.open();
    await settle(env, 80);
    expect(env.probe.ride.rideFinishState?.kind).toBe('pending-finalization');
  });

  // ---- The server is slower than STOP waits (#658) ----
  async function stopOnSlowServer(points = 5) {
    const id = await aRides(points);
    const g = gate();
    world().gate = g.wait;
    await env.act(async () => {
      await env.probe.ride.handleStopRide();
    });
    expect(env.probe.ride).toMatchObject({ isRecording: false, rideStopping: false, gpsRecoveryVisible: true });
    expect(env.probe.ride.rideFinishState).toMatchObject({ kind: 'pending-finalization', pendingUpload: points, rideId: id });
    expect(completionEffects().mock.calls.map(([state]) => state?.kind)).toEqual(['pending-finalization']);
    return { id, answer: async () => { world().gate = null; g.open(); await settle(env, 80); } };
  }

  test('the summary comes first; the ride counts once when the same sending ends, the summary stays', async () => {
    const { id, answer } = await stopOnSlowServer();
    const summary = env.probe.ride.rideFinishState;
    await answer();
    expect(world().finalizeCalls).toEqual([id]);
    expect(completionEffects().mock.calls.map(([state]) => state?.kind)).toEqual(['pending-finalization', 'durable-success']);
    expect(env.probe.ride.gpsRecoveryVisible).toBe(false);
    // The open summary looks for itself (useRideDelivered); a new state would open it again.
    expect(env.probe.ride.rideFinishState).toBe(summary);
  });

  test('signing out during that sending: no reward and no summary for the next account, the ride waits', async () => {
    const { id, answer } = await stopOnSlowServer();
    await logout(env);
    await login(env, 'b@x.pl');
    await answer();
    expect(completionEffects()).toHaveBeenCalledTimes(1);
    expect(env.probe.ride.rideFinishState).toBeNull();
    expect(env.probe.ride.gpsRecoveryVisible).toBe(false);
    expect(queued()).toMatchObject([{ activity_id: id, owner_user_id: 1 }]);
    await logout(env);
    await login(env, 'a@x.pl');
    await settle(env, 80);
    expect(world().finalizeCalls).toEqual([id]);
  });

  test('a new ride started during that sending keeps its view when the sending ends', async () => {
    world().nextSessionId = 601;
    const { id, answer } = await stopOnSlowServer();
    world().nextSessionId = 602;
    await start(env);
    await answer();
    expect(world().finalizeCalls).toEqual([id]);
    expect(env.probe.ride).toMatchObject({ isRecording: true, rideStopping: false });
    expect(tracking()).toMatchObject({ activityId: 602, isTracking: true });
  });
});
