/* eslint-env jest */
/**
 * The real hooks the app mounts (useRideLifecycle + useAuthSession wired as in
 * AppRoot) on top of the real GPS pipeline and a fake device/server.
 * Covers: one account's ride must never be shown to / controlled by the next
 * account in the same launch, and the ride screen must not wait for recovery.
 */

import { KILLED as _KILLED, resetWorld, world } from '../services/support/gpsWorld';

void _KILLED;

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
      createSession: (body: Record<string, unknown>) =>
        require('../../src/services/sessionDurability').createSessionWithDurability(body),
    },
  };
});
jest.mock('../../src/services/BrandingService', () => ({ BrandingService: { fetch: jest.fn() } }));
jest.mock('../../src/services/socialAuth', () => ({ SocialAuthService: { parseCallbackUrl: () => null } }));
jest.mock('../../src/services/OfflineCacheService', () => ({ OfflineCacheService: { clearHistory: jest.fn() } }));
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
};

type Env = {
  probe: Probe;
  gps: typeof import('../../src/services/GpsSyncManager');
  svc: typeof import('../../src/services/rideSessionService');
  act: typeof import('react-test-renderer').act;
  unmount: () => void;
};

const settle = async (env: Pick<Env, 'act'>, rounds = 40) => {
  await env.act(async () => {
    for (let i = 0; i < rounds; i += 1) await new Promise((r) => setImmediate(r));
  });
};

/** Start the app as on a fresh launch (module memory lost; store and keystore kept). */
async function launch(): Promise<Env> {
  jest.resetModules();
  (globalThis as unknown as { __users: Record<string, number> }).__users = USERS;
  world().taskHandler = null;
  /* eslint-disable @typescript-eslint/no-require-imports */
  const React = require('react') as typeof import('react');
  const TestRenderer = require('react-test-renderer') as typeof import('react-test-renderer');
  const { useRideLifecycle } = require('../../src/bootstrap/useRideLifecycle');
  const { useAuthSession } = require('../../src/bootstrap/useAuthSession');
  const gps = require('../../src/services/GpsSyncManager') as Env['gps'];
  const svc = require('../../src/services/rideSessionService') as Env['svc'];
  /* eslint-enable @typescript-eslint/no-require-imports */
  const probe = {} as Probe;
  function Harness() {
    const ride = useRideLifecycle();
    const auth = useAuthSession(ride.onUserSessionReady);
    probe.ride = ride;
    probe.auth = auth;
    return null;
  }
  let renderer!: import('react-test-renderer').ReactTestRenderer;
  await TestRenderer.act(async () => {
    renderer = TestRenderer.create(React.createElement(Harness));
  });
  const env: Env = { probe, gps, svc, act: TestRenderer.act, unmount: () => renderer.unmount() };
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

async function record(env: Env, n: number, startTs = 1_700_000_000_000) {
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

afterEach(() => {
  world().gate = null;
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
    expect(seqs).toEqual(seqs.map((_, i) => i + 1));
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
