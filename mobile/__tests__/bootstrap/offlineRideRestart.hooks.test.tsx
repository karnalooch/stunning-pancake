/* eslint-env jest */
/**
 * Restart during a ride without coverage (#461). Everything of the app is real:
 * both hooks (wired as in AppRoot), apiClient, authSession, authTokenStorage and
 * the GPS pipeline. Faked: the network (axios adapter), the keystore, the
 * encrypted store and the native GPS. Time is faked, so waiting is explicit.
 */
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { resetWorld, world } from '../services/support/gpsWorld';

jest.setTimeout(30_000);

jest.mock('../../src/services/gpsBackgroundProofLogging', () => ({
  isGpsBackgroundProofEnabled: () => false,
  logGpsBackgroundProof: () => undefined,
}));
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {
    addEventListener: (cb: (s: unknown) => void) => {
      const phone = (globalThis as unknown as { __phone461: Phone }).__phone461;
      phone.netListeners.add(cb);
      cb({ isConnected: phone.connected, isInternetReachable: phone.connected });
      return () => phone.netListeners.delete(cb);
    },
  },
}));
jest.mock('expo-secure-store', () => {
  const phone = () => (globalThis as unknown as { __phone461: Phone }).__phone461;
  return {
    isAvailableAsync: async () => true,
    getItemAsync: async (k: string) => {
      const gate = phone().readGate;
      if (gate?.key === k) await gate.wait;
      return phone().keystore.get(k) ?? null;
    },
    setItemAsync: async (k: string, v: string) => void phone().keystore.set(k, v),
    deleteItemAsync: async (k: string) => void phone().keystore.delete(k),
  };
});
jest.mock('expo-location', () => require('../services/support/gpsWorld').factories.location());
jest.mock('expo-task-manager', () => require('../services/support/gpsWorld').factories.taskManager());
jest.mock('../../src/services/gpsEncryptedStorage', () => {
  const store = require('../services/support/gpsWorld').factories.encryptedStorage();
  return {
    ...store,
    initializeGpsStorage: async () => {
      const { storeGate } = (globalThis as unknown as { __phone461: Phone }).__phone461;
      if (storeGate) await storeGate;
      return store.getGpsStorage();
    },
  };
});
jest.mock('../../src/services/FirebaseService', () => ({
  firebaseCapture: (e: unknown, code: string) =>
    (globalThis as unknown as { __phone461: Phone }).__phone461.logged.push(
      `${code} ${e} ${JSON.stringify(e)}`,
    ),
  setAnalyticsEvent: () => undefined,
  initFirebase: () => undefined,
}));
jest.mock('../../src/services/gpsLocalExport', () => ({ saveLocalRideSnapshot: async () => null }));
jest.mock('../../src/services/gpsWsIngest', () => ({
  WS_INGEST_ENABLED: false,
  postTelemetryBatchViaWs: async () => null,
}));
jest.mock('../../src/services/gpsTelemetryUrl', () => ({ TELEMETRY_URL: 'https://telemetry.test' }));
jest.mock('../../src/services/BrandingService', () => ({ BrandingService: { fetch: () => undefined } }));
jest.mock('../../src/services/socialAuth', () => ({
  SocialAuthService: {
    parseCallbackUrl: () => (globalThis as unknown as { __phone461: Phone }).__phone461.oauth,
  },
}));
jest.mock('../../src/services/OfflineCacheService', () => ({ OfflineCacheService: { clear: () => undefined } }));
jest.mock('../../src/services/PushNotificationService', () => ({ registerDevicePushToken: async () => undefined }));
jest.mock('../../src/bootstrap/storage', () => ({
  isOnboardingCompleteForUser: () => true,
  isOnboardingCompleteGlobal: () => true,
  setOnboardingCompleteForUser: () => undefined,
  setOnboardingCompleteGlobal: () => undefined,
}));
jest.mock('../../src/game/progression', () => ({ recordRideComplete: jest.fn() }));
jest.mock('../../src/game/quests', () => ({ syncRideQuestProgress: jest.fn() }));
jest.mock('../../src/features/ride/controller/applyRideCompletionEffects', () => ({
  applyDurableRideCompletionEffects: () => undefined,
}));
jest.mock('../../src/bootstrap/e2eGpsRecoveryHarness', () => ({
  runE2eGpsRecoveryHarnessIfEnabled: async () => undefined,
}));
// See rideAccountIsolation.hooks.test.tsx: one copy of React under pnpm.
jest.mock('@legendapp/state/react', () => ({
  useObservable: (init: unknown) => {
    const React = require('react') as typeof import('react');
    const { observable } = require('@legendapp/state') as typeof import('@legendapp/state');
    const ref = React.useRef<unknown>(null);
    if (!ref.current) ref.current = observable(init as object);
    return ref.current;
  },
}));

type Phone = {
  keystore: Map<string, string>;
  netListeners: Set<(s: unknown) => void>;
  connected: boolean;
  /** Reading this key waits. */
  readGate: { key: string; wait: Promise<void> } | null;
  /** Opening the encrypted GPS store waits. */
  storeGate: Promise<void> | null;
  oauth: { access: string; refresh: string } | null;
  logged: string[];
};
const phone = () => (globalThis as unknown as { __phone461: Phone }).__phone461;
const ACCESS = '4velo.auth.access';
const REFRESH = '4velo.auth.refresh';
const ACCOUNT = '4velo.auth.account';

// ---------------------------------------------------------------- the server
type Reply = { status: number; data?: unknown; headers?: Record<string, string> };
type Failure = 'offline' | 'timeout' | Reply;
const USERS: Record<string, number> = { 'a@x.pl': 1, 'b@x.pl': 2 };
const REFUSED: Reply = { status: 401, data: { detail: 'Token is blacklisted', code: 'token_not_valid' } };

const fresh = () => ({
  serial: 0,
  validAccess: new Set<string>(),
  validRefresh: new Set<string>(),
  /** Answer to every request (the phone has no coverage, the server is down). */
  down: null as Failure | null,
  refreshFailure: null as Failure | null,
  profileFailure: null as Failure | null,
  ingestFailure: null as Failure | null,
  finalizeFailure: null as Failure | null,
  /** Awaited by telemetry batches before they are answered. */
  ingestGate: null as Promise<void> | null,
  /** Every telemetry batch that reached the server: its id and the (fake) time. */
  batches: [] as { id: string; ride: number; at: number }[],
  finalizeAt: [] as number[],
  tokenFailure: null as Failure | null,
  /** Awaited by profile requests before they are answered. */
  profileGate: null as Promise<void> | null,
  loginGate: null as Promise<void> | null,
  requests: [] as { method: string; path: string; user: number | null }[],
  nextRide: 501,
  owners: new Map<number, number>(),
  points: new Map<number, number[]>(),
  finalized: new Map<number, { end_time: string; distance: number }>(),
});
let server = fresh();

/** Access tokens look like `a:<user>:<n>`, refresh tokens like `r:<user>:<n>`. */
function issue(user: number) {
  server.serial += 1;
  const pair = { access: `a:${user}:${server.serial}`, refresh: `r:${user}:${server.serial}` };
  server.validAccess.add(pair.access);
  server.validRefresh.add(pair.refresh);
  return pair;
}

async function answer(path: string, token: string, body: any): Promise<Failure> {
  if (server.down) return server.down;
  if (path.includes('/auth/token/refresh/')) {
    if (server.refreshFailure) return server.refreshFailure;
    if (!server.validRefresh.delete(body.refresh)) return REFUSED;
    return { status: 200, data: issue(Number(body.refresh.split(':')[1])) };
  }
  if (path.includes('/auth/token/')) {
    if (server.loginGate) await server.loginGate;
    const user = USERS[body.username];
    return user ? { status: 200, data: issue(user) } : REFUSED;
  }
  if (path.includes('telemetry.test')) {
    const ride = Number(token.split(':')[1]);
    server.batches.push({ id: body.client_batch_id, ride, at: Date.now() });
    const failure = server.ingestFailure;
    if (server.ingestGate) await server.ingestGate;
    if (failure) return failure;
    const seqs = server.points.get(ride) ?? [];
    seqs.push(...body.packets.map((p: { seq: number }) => p.seq));
    server.points.set(ride, seqs);
    return {
      status: 202,
      data: { acked: true, inserted: body.packets.length, client_batch_id: body.client_batch_id },
    };
  }
  const isProfile = path.includes('/users/profile/');
  if (isProfile) {
    const failure = server.profileFailure;
    if (server.profileGate) await server.profileGate;
    if (server.down) return server.down;
    if (failure) return failure;
  }
  if (!server.validAccess.has(token)) return { status: 401, data: { detail: 'Token not valid' } };
  const user = Number(token.split(':')[1]);
  if (isProfile) return { status: 200, data: { id: user, username: `u${user}`, tenant_id: null } };
  const ride = Number(/sessions\/(\d+)/.exec(path)?.[1]);
  if (!ride) {
    const id = server.nextRide++;
    server.owners.set(id, user);
    return { status: 201, data: { id } };
  }
  if (server.owners.get(ride) !== user) return { status: 404, data: {} };
  if (path.includes('telemetry-token')) {
    if (server.tokenFailure) return server.tokenFailure;
    return { status: 200, data: { token: `t:${ride}`, expires_at: '', audience: 'telemetry', activity_id: ride } };
  }
  if (path.includes('finalize')) {
    server.finalizeAt.push(Date.now());
    if (server.finalizeFailure) return server.finalizeFailure;
    server.finalized.set(ride, body);
  }
  return { status: 200, data: { id: ride } };
}

async function adapter(config: InternalAxiosRequestConfig) {
  const path = `${config.url}`;
  const token = `${config.headers.Authorization ?? ''}`.replace('Bearer ', '');
  const body = typeof config.data === 'string' ? JSON.parse(config.data) : (config.data ?? {});
  server.requests.push({
    method: `${config.method}`,
    path,
    user: token.startsWith('a:') ? Number(token.split(':')[1]) : null,
  });
  await Promise.resolve();
  const reply = await answer(path, token, body);
  if (reply === 'offline') throw new AxiosError('Network Error', AxiosError.ERR_NETWORK, config);
  if (reply === 'timeout') throw new AxiosError('timeout of 15000ms exceeded', AxiosError.ECONNABORTED, config);
  const response = {
    status: reply.status, statusText: '', data: reply.data, headers: new AxiosHeaders(reply.headers), config,
  };
  if (reply.status < 300) return response;
  throw new AxiosError('refused', AxiosError.ERR_BAD_REQUEST, config, {}, response);
}
const requestsTo = (fragment: string) => server.requests.filter((r) => r.path.includes(fragment));
const profiles = () => requestsTo('/users/profile/').length;

// ------------------------------------------------------------------- the app
type Env = {
  ride: ReturnType<typeof import('../../src/bootstrap/useRideLifecycle').useRideLifecycle>;
  auth: ReturnType<typeof import('../../src/bootstrap/useAuthSession').useAuthSession>;
  gps: typeof import('../../src/services/GpsSyncManager');
  svc: typeof import('../../src/services/rideSessionService');
  act: typeof import('react-test-renderer').act;
  unmount: () => void;
  foreground: () => void;
  openUrl: () => void;
  messages: string[];
  /** Whether a ride was on the screen at each render. */
  shown: boolean[];
};
let env: Env;

const tick = async (rounds = 60) => {
  for (let i = 0; i < rounds; i += 1) await new Promise((r) => setImmediate(r));
};
const settle = () => env.act(async () => tick());
/** Time passes on the phone. */
const pass = (ms: number) =>
  env.act(async () => {
    for (let left = ms; left > 0; left -= 1000) {
      await jest.advanceTimersByTimeAsync(Math.min(left, 1000));
      await tick(3);
    }
    await tick();
  });

async function launch(): Promise<void> {
  jest.resetModules();
  world().taskHandler = null;
  phone().netListeners.clear();
  /* eslint-disable @typescript-eslint/no-require-imports */
  require('axios').defaults.adapter = adapter;
  const { AppState, Linking } = require('react-native') as typeof import('react-native');
  const appState: ((s: string) => void)[] = [];
  const urls: ((e: { url: string }) => void)[] = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, cb: (s: string) => void) => {
    appState.push(cb);
    return { remove: () => appState.splice(appState.indexOf(cb), 1) };
  }) as never);
  jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(null);
  jest.spyOn(Linking, 'addEventListener').mockImplementation(((_: string, cb: (e: { url: string }) => void) => {
    urls.push(cb);
    return { remove: () => undefined };
  }) as never);
  const React = require('react') as typeof import('react');
  const TestRenderer = require('react-test-renderer') as typeof import('react-test-renderer');
  const { useRideLifecycle } = require('../../src/bootstrap/useRideLifecycle');
  const { useAuthSession } = require('../../src/bootstrap/useAuthSession');
  const messages: string[] = [];
  const shown: boolean[] = [];
  const next = {
    gps: require('../../src/services/GpsSyncManager'),
    svc: require('../../src/services/rideSessionService'),
    act: TestRenderer.act,
    messages,
    shown,
    foreground: () => [...appState].forEach((cb) => cb('active')),
    openUrl: () => urls.forEach((cb) => cb({ url: 'velo://oauth' })),
  } as unknown as Env;
  /* eslint-enable @typescript-eslint/no-require-imports */
  const options = {
    onEdgeMessage: (m: { title: string } | null) => void (m && messages.push(m.title)),
    onStartRideError: (m: string | null) => void (m && messages.push(m)),
  };
  function Harness() {
    const ride = useRideLifecycle(options);
    const auth = useAuthSession(ride.onUserSessionReady, ride.onOfflineAccount);
    next.ride = ride;
    next.auth = auth;
    shown.push(ride.isRecording);
    return null;
  }
  let renderer!: import('react-test-renderer').ReactTestRenderer;
  env = next;
  await TestRenderer.act(async () => {
    renderer = TestRenderer.create(React.createElement(Harness));
  });
  env.unmount = () => renderer.unmount();
  await settle();
}
/** The process dies; keystore, GPS store and the server stay. */
const kill = () => {
  env.gps.stopGpsBackgroundSync();
  env.unmount();
  jest.clearAllTimers();
};
const restart = async () => {
  kill();
  await launch();
};

const signedIn = () => env.auth.auth.isAuthenticated.get();
const loading = () => env.auth.auth.isLoading.get();
const shownUser = () => env.auth.auth.user.get()?.id ?? null;

async function login(email: string) {
  await env.act(async () => {
    env.auth.auth.mode.set('login');
    env.auth.auth.email.set(email);
    env.auth.auth.password.set('pw');
  });
  await env.act(async () => env.auth.handleAuth());
  await settle();
}
async function logout() {
  await env.act(async () => env.auth.handleLogout());
  await settle();
}
let clock = 1_700_000_000_000;
async function record(n: number) {
  await env.act(async () => {
    const start = (clock += 1_000_000);
    await world().taskHandler!({
      data: {
        locations: Array.from({ length: n }, (_, i) => ({
          coords: { latitude: 52.123456 + i * 0.0003, longitude: 21, altitude: 100, speed: 3, accuracy: 5 },
          timestamp: start + i * 10_000,
        })),
      },
    });
    env.svc.getRideGpsManager(null).startStatsUpdates();
  });
}
const tracking = () =>
  JSON.parse(world().mem.get('tracking_state') ?? 'null') as {
    isTracking: boolean; isPaused?: boolean; activityId: number | null; userId: number | null;
  } | null;
const queued = () =>
  JSON.parse(world().mem.get('pending_finalizations') ?? '[]') as {
    activity_id: number; owner_user_id: number; end_time: string; distance_m: number;
  }[];
const press = (action: () => Promise<unknown>) =>
  env.act(async () => {
    await action();
  });
const offline = () => {
  server.down = 'offline';
  phone().connected = false;
};
const networkEvent = (connected: boolean) =>
  env.act(async () => {
    phone().connected = connected;
    [...phone().netListeners].forEach((cb) => cb({ isConnected: connected, isInternetReachable: connected }));
  });
async function coverage() {
  server.down = null;
  await networkEvent(true);
}
function gate() {
  let open!: () => void;
  const wait = new Promise<void>((r) => {
    open = r;
  });
  return { wait, open };
}
const upTo = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
const deliveredSeqs = (ride: number) => [...(server.points.get(ride) ?? [])].sort((a, b) => a - b);

/** A is signed in and rides; the ride is optionally paused. */
async function aRides(state: 'active' | 'paused' = 'active', n = 5): Promise<number> {
  await login('a@x.pl');
  await press(async () => expect(await env.ride.handleStartRide('BIKE')).toBe(true));
  await record(n);
  if (state === 'paused') await press(() => env.ride.pause());
  return tracking()!.activityId!;
}

let consoleOutput: string[] = [];
beforeEach(async () => {
  jest.useFakeTimers({ doNotFake: ['setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask'] });
  consoleOutput = [];
  for (const level of ['log', 'warn'] as const) {
    jest.spyOn(console, level).mockImplementation((...args) => void consoleOutput.push(args.join(' ')));
  }
  resetWorld();
  server = fresh();
  (globalThis as unknown as { __phone461: Phone }).__phone461 = {
    keystore: new Map(), netListeners: new Set(), connected: true, readGate: null, storeGate: null, oauth: null,
    logged: [],
  };
  await launch();
});
afterEach(() => {
  kill();
  // Neither tokens nor positions in the console or in error reports, in any scenario.
  const output = [...consoleOutput, ...phone().logged].join('\n');
  jest.useRealTimers();
  jest.restoreAllMocks();
  expect(output).not.toMatch(/\b[ar]:\d:\d|52\.12/);
});

describe('1. restart without coverage during a ride', () => {
  const failures: [string, Failure][] = [
    ['no network', 'offline'],
    ['timeout', 'timeout'],
    ['429', { status: 429, data: {} }],
    ['500', { status: 500, data: '<html>' }],
    ['503', { status: 503, data: '<html>' }],
  ];
  test.each(failures)('%s: the active ride is on the screen, pause and resume work', async (_n, failure) => {
    const ride = await aRides();
    const distance = env.ride.liveDistanceKm;
    server.down = failure;
    await restart();
    expect({ loading: loading(), signedIn: signedIn(), user: shownUser() }).toEqual({
      loading: false, signedIn: true, user: 1,
    });
    expect(env.auth.auth.isOnboarded.get()).toBe(true);
    expect([env.ride.isRecording, env.ride.ridePaused]).toEqual([true, false]);
    expect(env.ride.liveDistanceKm).toBeCloseTo(distance, 6);

    await press(async () => expect(await env.ride.pause()).toBe(true));
    expect(env.ride.ridePaused).toBe(true);
    expect(tracking()).toMatchObject({ activityId: ride, isTracking: false, isPaused: true });
    await record(3); // paused: not recorded
    await press(async () => expect(await env.ride.resume()).toBe(true));
    expect(env.ride.ridePaused).toBe(false);
    await record(4);
    expect(JSON.parse(world().mem.get('gps_buffer')!)).toHaveLength(9);
    expect(phone().keystore.get(ACCOUNT)).toBe('1');
  });

  test('the paused ride comes back paused and can be resumed', async () => {
    const ride = await aRides('paused');
    offline();
    await restart();
    expect([signedIn(), env.ride.isRecording, env.ride.ridePaused]).toEqual([true, true, true]);
    await press(async () => expect(await env.ride.resume()).toBe(true));
    expect(tracking()).toMatchObject({ activityId: ride, isTracking: true, isPaused: false });
  });

  test('also when the access token expired and the refresh gets no answer', async () => {
    await aRides();
    server.validAccess.clear();
    server.refreshFailure = { status: 503, data: {} };
    await restart();
    expect([signedIn(), env.ride.isRecording]).toEqual([true, true]);
  });

  test('a captive portal answering 200 is not the account: the ride is shown and not paused', async () => {
    await aRides();
    server.down = { status: 200, data: '<html>login to wifi</html>' };
    await restart();
    expect([signedIn(), shownUser(), env.ride.isRecording, env.ride.ridePaused]).toEqual([true, 1, true, false]);
    expect(tracking()).toMatchObject({ isTracking: true });
  });

  test('a network that hangs does not hold the ride behind the splash', async () => {
    await aRides();
    const g = gate();
    server.profileGate = g.wait;
    await restart();
    await pass(4_000);
    expect([loading(), signedIn(), env.ride.isRecording]).toEqual([false, true, true]);
    server.profileGate = null;
    g.open();
    await pass(10_000);
    expect(env.auth.auth.user.get()?.username).toBe('u1');
    expect(env.ride.isRecording).toBe(true);
  });

  test('the phone refuses to start GPS again: pause and STOP are there all the same', async () => {
    const ride = await aRides();
    offline();
    const refused = Promise.reject(new Error('GPS not allowed'));
    refused.catch(() => undefined);
    world().nativeStartGate = refused;
    await restart();
    expect([signedIn(), env.ride.isRecording]).toEqual([true, true]);
    await press(() => env.ride.handleStopRide());
    expect(queued()).toEqual([expect.objectContaining({ activity_id: ride })]);
    expect(env.ride.isRecording).toBe(false);
  });

  test('starting a new ride says there is no connection and leaves nothing behind', async () => {
    await aRides();
    offline();
    await restart();
    await press(() => env.ride.handleStopRide());
    await press(async () => expect(await env.ride.handleStartRide('BIKE')).toBe(false));
    expect(env.messages.at(-1)).toMatch(/Brak połączenia/);
    expect(world().mem.get('pending_sessions')).toBeUndefined();
    expect(signedIn()).toBe(true);
  });
});

describe('2. STOP without coverage', () => {
  test.each(['active', 'paused'] as const)('of the %s ride: at once, for good, queued', async (state) => {
    const ride = await aRides(state);
    offline();
    await restart();
    expect(env.ride.isRecording).toBe(true);
    const before = server.requests.length;
    await press(() => env.ride.handleStopRide()); // no time passes: it does not wait for the network
    expect(env.ride.isRecording).toBe(false);
    expect(env.ride.rideFinishState?.kind).toBe('pending-finalization');
    expect(tracking()).toMatchObject({ isTracking: false, isPaused: false });
    expect(queued()).toEqual([expect.objectContaining({ activity_id: ride, owner_user_id: 1 })]);
    expect(queued()[0]!.distance_m).toBeGreaterThan(0);
    expect(server.requests.length).toBe(before);
    const stop = queued()[0]!;
    await record(3);

    await restart(); // the stopped ride does not come back
    expect(env.ride.isRecording).toBe(false);
    expect(queued()).toEqual([stop]);

    await coverage();
    await pass(10_000);
    expect(deliveredSeqs(ride)).toEqual(upTo(5));
    expect(server.finalized.get(ride)).toEqual({ end_time: stop.end_time, distance: stop.distance_m });
    expect(queued()).toEqual([]);
  });
});

describe('3. coverage comes back', () => {
  test('the app signs in, delivers, keeps the ride on the screen and then stops asking', async () => {
    const ride = await aRides();
    offline();
    await restart();
    await record(3);
    await pass(20_000);
    const renders = env.shown.length;
    await coverage();
    await pass(6_000);
    expect(env.auth.auth.user.get()?.username).toBe('u1');
    expect(env.auth.auth.isOfflineRide.get()).toBe(false);
    expect(env.ride.isRecording).toBe(true);
    expect(env.shown.slice(renders)).not.toContain(false); // the screen never blinks
    expect(deliveredSeqs(ride)).toEqual(upTo(8));
    const asked = profiles();
    await pass(600_000);
    await coverage();
    await pass(60_000);
    expect(profiles()).toBe(asked);

    await press(() => env.ride.handleStopRide());
    expect(server.finalized.has(ride)).toBe(true);
    expect(env.ride.rideFinishState?.kind).toBe('durable-success');
  });

  test('a ride stopped offline is delivered and finalized without a restart', async () => {
    const ride = await aRides();
    offline();
    await restart();
    await press(() => env.ride.handleStopRide());
    const { end_time } = queued()[0]!;
    await coverage();
    await pass(6_000);
    expect(deliveredSeqs(ride)).toEqual(upTo(5));
    expect(server.finalized.get(ride)?.end_time).toBe(end_time);
    expect(queued()).toEqual([]);
  });

  test('STOP pressed while the account is being confirmed: finished once, nothing lost', async () => {
    const ride = await aRides();
    offline();
    await restart();
    const g = gate();
    world().nativeStopGate = g.wait;
    let stopping!: Promise<unknown>;
    await env.act(async () => {
      stopping = env.ride.handleStopRide();
      await tick(5);
    });
    await coverage();
    await pass(6_000);
    g.open();
    world().nativeStopGate = null;
    await env.act(async () => {
      await stopping;
    });
    await settle();
    expect(env.ride.isRecording).toBe(false);
    expect(deliveredSeqs(ride)).toEqual(upTo(5));
    expect(server.finalized.has(ride)).toBe(true);
    expect(queued()).toEqual([]);
    expect(tracking()).toMatchObject({ isTracking: false });
  });

  test('STOP finished while the confirmed ride is being restored: it does not come back', async () => {
    await aRides();
    offline();
    await restart();
    expect(env.ride.isRecording).toBe(true);
    const g = gate();
    world().hasStartedGate = g.wait; // the restore waits for the native side
    await coverage();
    await pass(6_000);
    world().hasStartedGate = null;
    await press(() => env.ride.handleStopRide());
    g.open();
    await settle();
    expect(env.ride.isRecording).toBe(false);
  });

  test('the expired access token is renewed and the remembered account survives the rotation', async () => {
    await aRides();
    offline();
    server.validAccess.clear();
    await restart();
    await coverage();
    await pass(6_000);
    expect(env.auth.auth.user.get()?.username).toBe('u1');
    expect(server.validRefresh.has(phone().keystore.get(REFRESH)!)).toBe(true);
    expect(phone().keystore.get(ACCOUNT)).toBe('1');
  });

  test('tokens renewed during the ride still open it at the next restart', async () => {
    await aRides();
    const before = phone().keystore.get(REFRESH);
    server.validAccess.clear();
    await press(() => env.gps.runManualGpsRecovery());
    expect(phone().keystore.get(REFRESH)).not.toBe(before);
    offline();
    await restart();
    expect([signedIn(), env.ride.isRecording]).toEqual([true, true]);
  });

  test('a server outage the phone gets no event about ends by itself', async () => {
    await aRides();
    server.down = { status: 503, data: {} };
    await restart();
    server.down = null;
    await pass(60_000);
    expect(env.auth.auth.user.get()?.username).toBe('u1');
  });

  test('no request loop: half an hour without an answer, a flapping network, the app opened again and again', async () => {
    await aRides();
    server.down = 'timeout';
    await restart();
    expect(env.ride.isRecording).toBe(true);
    server.requests = [];
    await pass(1_800_000);
    expect(server.requests.length).toBeGreaterThan(25);
    expect(server.requests.length).toBeLessThanOrEqual(35);
    expect(server.requests.every((r) => r.path.includes('/users/profile/'))).toBe(true);

    server.requests = [];
    for (let i = 0; i < 50; i += 1) {
      await networkEvent(false);
      await networkEvent(true);
      await env.act(async () => env.foreground());
      await pass(200);
    }
    expect(server.requests.length).toBeLessThanOrEqual(4);
  });

  test('opening the app again asks sooner than the timer, but Retry-After is respected', async () => {
    await aRides();
    server.down = { status: 429, data: {}, headers: { 'retry-after': '120' } };
    await restart();
    const asked = profiles();
    server.down = null;
    await pass(60_000);
    await env.act(async () => env.foreground());
    await pass(50_000);
    expect(profiles()).toBe(asked);
    await pass(15_000);
    expect(env.auth.auth.user.get()?.username).toBe('u1');

    server.down = 'timeout';
    await restart();
    await pass(300_000); // the timer is at one attempt per minute by now
    server.down = null;
    await pass(5_000);
    await env.act(async () => env.foreground());
    await pass(1_000);
    expect(env.auth.auth.user.get()?.username).toBe('u1');
  });
});

describe('4. the server refuses', () => {
  test.each<[string, Reply]>([
    ['400', { status: 400, data: { refresh: ['invalid'] } }],
    ['401', REFUSED],
  ])('%s after coverage comes back: login screen, nothing remembered, recording goes on', async (_n, refusal) => {
    const ride = await aRides();
    offline();
    await restart();
    expect(env.ride.isRecording).toBe(true);
    server.validAccess.clear();
    server.refreshFailure = refusal;
    await coverage();
    await pass(6_000);
    expect([signedIn(), shownUser(), env.ride.isRecording]).toEqual([false, null, false]);
    expect(env.auth.auth.mode.get()).toBe('login');
    expect([...phone().keystore.keys()]).toEqual([]);
    await record(2);
    expect(tracking()).toMatchObject({ activityId: ride, isTracking: true });
    const asked = server.requests.length;
    await pass(300_000);
    expect(server.requests.length).toBe(asked);

    offline();
    await restart();
    expect([signedIn(), env.ride.isRecording]).toEqual([false, false]);
  });

  test('refused at launch: login screen at once', async () => {
    await aRides();
    server.validAccess.clear();
    server.validRefresh.clear();
    await restart();
    expect([loading(), signedIn(), env.ride.isRecording]).toEqual([false, false, false]);
    expect([...phone().keystore.keys()]).toEqual([]);
  });

  test('any other answer about the account (403) does not open the ride', async () => {
    await aRides();
    server.profileFailure = { status: 403, data: {} };
    await restart();
    expect([loading(), signedIn(), env.ride.isRecording]).toEqual([false, false, false]);
    expect(phone().keystore.has(REFRESH)).toBe(true);
  });

  test('403 after coverage comes back: login screen, tokens stay, no more questions', async () => {
    const ride = await aRides();
    offline();
    await restart();
    expect(env.ride.isRecording).toBe(true);
    server.profileFailure = { status: 403, data: {} };
    await coverage();
    await pass(6_000);
    expect([signedIn(), shownUser(), env.ride.isRecording]).toEqual([false, null, false]);
    expect(phone().keystore.has(REFRESH)).toBe(true);
    expect(tracking()).toMatchObject({ activityId: ride, isTracking: true });
    const asked = server.requests.length;
    await pass(300_000);
    expect(server.requests.length).toBe(asked);
  });
});

describe('5. somebody else', () => {
  test('signs in on the phone: restarted without coverage, the ride of A is not shown to B', async () => {
    const ride = await aRides();
    await logout();
    expect([...phone().keystore.keys()]).toEqual([]);
    await login('b@x.pl');
    expect(phone().keystore.get(ACCOUNT)).toBe('2');
    offline();
    await restart();
    expect([signedIn(), shownUser(), env.ride.isRecording, env.ride.liveDistanceKm]).toEqual([false, null, false, 0]);
    await press(() => env.svc.stopRideSession(2));
    await press(() => env.svc.pauseRideSession(2));
    expect(tracking()).toMatchObject({ activityId: ride, userId: 1, isPaused: true });
    expect(queued()).toEqual([]);

    await coverage();
    await pass(6_000);
    expect([signedIn(), shownUser(), env.ride.isRecording]).toEqual([true, 2, false]);
    expect(requestsTo(`sessions/${ride}`).filter((r) => r.user === 2)).toEqual([]);
    await logout();
    await login('a@x.pl');
    expect([env.ride.isRecording, env.ride.ridePaused]).toEqual([true, true]);
  });

  test('signs in but the profile never arrives: the tokens of B never open the ride of A', async () => {
    const ride = await aRides();
    server.refreshFailure = REFUSED;
    server.validAccess.clear();
    await press(() => env.svc.startRideSession({ userId: 1 }).catch(() => undefined)); // the session of A ends
    expect(signedIn()).toBe(false);
    server.refreshFailure = null;
    server.profileFailure = 'offline';
    await login('b@x.pl');
    expect(phone().keystore.get(ACCESS)).toMatch(/^a:2/);
    expect(phone().keystore.has(ACCOUNT)).toBe(false);
    offline();
    await restart();
    expect([signedIn(), env.ride.isRecording]).toEqual([false, false]);
    expect(tracking()).toMatchObject({ activityId: ride, userId: 1 });
  });

  test('signs in by link while the ride of A is shown offline: A disappears, also without a profile', async () => {
    const ride = await aRides();
    offline();
    await restart();
    expect(env.ride.isRecording).toBe(true);
    const openLink = () =>
      env.act(async () => {
        phone().oauth = issue(2);
        env.openUrl();
        await tick();
      });
    server.down = null;
    server.profileFailure = 'offline';
    await openLink();
    expect([signedIn(), shownUser(), env.ride.isRecording]).toEqual([false, null, false]);
    expect(phone().keystore.has(ACCOUNT)).toBe(false);
    server.profileFailure = null;
    await openLink();
    await pass(120_000);
    expect([signedIn(), shownUser(), env.ride.isRecording]).toEqual([true, 2, false]);
    expect(tracking()).toMatchObject({ activityId: ride, userId: 1, isPaused: true });
    expect(requestsTo(`sessions/${ride}`).filter((r) => r.user === 2)).toEqual([]);
  });

  test('is remembered while the ride of A is being recorded: not shown and not touched', async () => {
    const ride = await aRides();
    phone().keystore.set(ACCOUNT, '2');
    offline();
    await restart();
    expect([signedIn(), shownUser(), env.ride.isRecording]).toEqual([false, null, false]);
    expect(tracking()).toMatchObject({ activityId: ride, userId: 1, isTracking: true });
  });

  test('the answer about A arrives after B signed in: the screen and the memory stay B', async () => {
    await aRides();
    offline();
    await restart();
    const g = gate();
    server.profileGate = g.wait;
    const asked = profiles();
    await coverage();
    await pass(5_000); // the question about A is on its way
    expect(profiles()).toBe(asked + 1);
    server.profileGate = null;
    await logout();
    await login('b@x.pl');
    g.open();
    await settle();
    await pass(120_000);
    expect([signedIn(), shownUser(), env.ride.isRecording]).toEqual([true, 2, false]);
    expect(phone().keystore.get(ACCOUNT)).toBe('2');
    expect(phone().keystore.get(ACCESS)).toMatch(/^a:2/);
  });

  test('the server says the tokens are of another account: the ride closes and waits for A', async () => {
    const ride = await aRides();
    offline();
    phone().keystore.set(ACCESS, issue(2).access);
    await restart();
    await coverage();
    await pass(6_000);
    expect([shownUser(), env.ride.isRecording, env.ride.liveDistanceKm]).toEqual([2, false, 0]);
    expect(phone().keystore.get(ACCOUNT)).toBe('2');
    expect(tracking()).toMatchObject({ activityId: ride, userId: 1, isPaused: true });
    expect(server.points.size).toBe(0);
  });
});

describe('6. nothing to show', () => {
  test('no ride on the phone: login screen; with coverage back the app signs in by itself', async () => {
    await login('a@x.pl');
    offline();
    await restart();
    expect([loading(), signedIn(), env.ride.isRecording]).toEqual([false, false, false]);
    expect(phone().keystore.has(ACCESS)).toBe(true);
    await pass(30_000);
    await coverage();
    await pass(6_000);
    expect([signedIn(), shownUser()]).toEqual([true, 1]);
    const asked = profiles();
    await pass(300_000);
    expect(profiles()).toBe(asked);
  });

  test('tokens without a remembered account (older version): login screen, the ride keeps recording', async () => {
    const ride = await aRides();
    phone().keystore.delete(ACCOUNT);
    offline();
    await restart();
    expect([signedIn(), env.ride.isRecording]).toEqual([false, false]);
    await record(2);
    await coverage();
    await pass(6_000);
    expect([signedIn(), env.ride.isRecording]).toEqual([true, true]);
    expect(deliveredSeqs(ride)).toEqual(upTo(7));
  });

  test('signing in by hand wins over the stored session that is being restored', async () => {
    await login('a@x.pl');
    offline();
    await restart();
    const g = gate();
    server.profileGate = g.wait;
    const asked = profiles();
    await coverage();
    await pass(5_000); // the stored session of A is being checked
    expect(profiles()).toBe(asked + 1);
    server.profileGate = null;
    await login('b@x.pl');
    g.open();
    await settle();
    await pass(120_000);
    expect([signedIn(), shownUser()]).toEqual([true, 2]);
    expect(phone().keystore.get(ACCOUNT)).toBe('2');
  });

  test('while somebody is signing in by hand the stored session is neither opened nor asked about', async () => {
    await login('a@x.pl');
    offline();
    await restart();
    const stored = gate();
    const typed = gate();
    server.profileGate = stored.wait;
    server.loginGate = typed.wait;
    await coverage();
    await pass(5_000); // the stored session of A is being checked
    let signing!: Promise<void>;
    await env.act(async () => {
      env.auth.auth.mode.set('login');
      env.auth.auth.email.set('b@x.pl');
      env.auth.auth.password.set('pw');
      signing = env.auth.handleAuth();
      await tick(5);
    });
    server.profileGate = null;
    stored.open();
    await settle();
    expect([signedIn(), shownUser()]).toEqual([false, null]);
    const asked = profiles();
    await pass(120_000);
    expect(profiles()).toBe(asked);
    typed.open();
    await env.act(async () => signing);
    await settle();
    expect([signedIn(), shownUser()]).toEqual([true, 2]);
  });
});

describe('7. the account changes while the offline start is waiting', () => {
  test('signed in by link while the remembered account is being read', async () => {
    await aRides();
    offline();
    const g = gate();
    phone().readGate = { key: ACCOUNT, wait: g.wait };
    await restart();
    server.down = null;
    phone().oauth = issue(2);
    await env.act(async () => {
      env.openUrl();
      await tick();
      phone().readGate = null;
      g.open();
      await tick();
    });
    await settle();
    expect([loading(), signedIn(), shownUser(), env.ride.isRecording]).toEqual([false, true, 2, false]);
    expect(env.shown).not.toContain(true);
  });

  /** B signs in by link while `hold` keeps the offline start of A waiting. */
  async function linkDuring(g: ReturnType<typeof gate>, release: () => void) {
    server.down = null;
    phone().oauth = issue(2);
    await env.act(async () => {
      env.openUrl();
      await tick();
      release();
      g.open();
      await tick();
    });
    await settle();
    expect([signedIn(), shownUser(), env.gps.getActiveGpsOwner()]).toEqual([true, 2, 2]);
    expect([loading(), env.ride.isRecording, env.auth.auth.isOfflineRide.get()]).toEqual([false, false, false]);
    expect(tracking()).toMatchObject({ userId: 1, isPaused: true });
  }

  test('signed in by link while the ride is being looked up', async () => {
    await aRides();
    offline();
    const account = gate();
    phone().readGate = { key: ACCOUNT, wait: account.wait };
    await restart();
    const g = gate();
    phone().storeGate = g.wait;
    phone().readGate = null;
    account.open();
    await settle(); // the lookup now waits for the store
    await linkDuring(g, () => (phone().storeGate = null));
  });

  test('signed in by link while the ride is being restored', async () => {
    await aRides();
    offline();
    const g = gate();
    world().hasStartedGate = g.wait;
    await restart();
    expect(env.gps.getActiveGpsOwner()).toBe(1);
    await linkDuring(g, () => (world().hasStartedGate = null));
  });

  test('signed out while the ride is being restored: it is paused and not shown', async () => {
    const ride = await aRides();
    offline();
    const g = gate();
    world().hasStartedGate = g.wait;
    await restart();
    await logout();
    world().hasStartedGate = null;
    g.open();
    await settle();
    await pass(120_000);
    expect([signedIn(), shownUser(), env.ride.isRecording]).toEqual([false, null, false]);
    expect(tracking()).toMatchObject({ activityId: ride, userId: 1, isTracking: false, isPaused: true });
    expect([...phone().keystore.keys()]).toEqual([]);
  });

  test('signed out offline with the confirmation on its way: nobody comes back', async () => {
    await aRides();
    offline();
    await restart();
    const g = gate();
    server.profileGate = g.wait;
    await coverage();
    await pass(5_000);
    await logout();
    server.profileGate = null;
    g.open();
    await pass(120_000);
    expect([signedIn(), shownUser(), env.ride.isRecording]).toEqual([false, null, false]);
    expect([...phone().keystore.keys()]).toEqual([]);
  });

  test('signed out while the confirmed ride is being restored', async () => {
    await aRides();
    offline();
    await restart();
    const g = gate();
    world().hasStartedGate = g.wait;
    await coverage();
    await pass(6_000);
    await logout();
    world().hasStartedGate = null;
    g.open();
    await settle();
    expect([signedIn(), env.ride.isRecording]).toEqual([false, false]);
    expect(tracking()).toMatchObject({ userId: 1, isPaused: true });
  });
});

describe('8. STOP while the server does not answer (#463)', () => {
  const unavailable: [string, () => void][] = [
    ['503', () => void (server.ingestFailure = { status: 503, data: '<html>' })],
    ['timeout', () => void (server.ingestFailure = 'timeout')],
    ['no network', () => offline()],
  ];
  const back = async () => {
    server.ingestFailure = null;
    server.finalizeFailure = null;
    server.tokenFailure = null;
    if (!phone().connected) await coverage();
  };
  /** STOP keeps trying for a while on its own; time has to pass for it to return. */
  async function stop() {
    let done = false;
    const pressed = env.act(async () => {
      const stopping = env.ride.handleStopRide().then(() => void (done = true));
      for (let i = 0; i < 400 && !done; i += 1) {
        await jest.advanceTimersByTimeAsync(1000);
        await tick(3);
      }
      await stopping;
    });
    await pressed;
    await settle();
  }

  test.each(unavailable)('%s: the ride is sent and finished without any action', async (_n, fail) => {
    const ride = await aRides();
    fail();
    await stop();
    const queuedStop = queued()[0]!;
    expect(env.ride.rideFinishState?.kind).toBe('pending-finalization');
    expect(env.ride.gpsRecoveryVisible).toBe(true);
    await pass(90_000);
    expect(server.finalized.has(ride)).toBe(false);

    await back();
    await pass(300_000);
    expect(deliveredSeqs(ride)).toEqual(upTo(5));
    expect(server.finalized.get(ride)).toEqual({
      end_time: queuedStop.end_time,
      distance: queuedStop.distance_m,
    });
    expect(queued()).toEqual([]);
    expect(JSON.parse(world().mem.get('gps_outbox') ?? '[]')).toEqual([]);
    expect(env.ride.gpsRecoveryVisible).toBe(false);

    const asked = server.requests.length;
    await pass(1_200_000);
    expect(server.requests.length).toBe(asked); // nothing left: no more requests
    expect(server.finalizeAt).toHaveLength(1);
  });

  test('the points went through, only finishing failed: it is finished alone, once', async () => {
    const ride = await aRides();
    server.finalizeFailure = { status: 503, data: {} };
    await stop();
    expect(deliveredSeqs(ride)).toEqual(upTo(5));
    expect(queued()).toHaveLength(1);
    await back();
    const before = server.finalizeAt.length;
    await pass(300_000);
    expect(server.finalized.has(ride)).toBe(true);
    expect(server.finalizeAt).toHaveLength(before + 1);
    expect(deliveredSeqs(ride)).toEqual(upTo(5));
    expect(env.ride.gpsRecoveryVisible).toBe(false);
  });

  test.each<[string, Failure]>([
    ['503', { status: 503, data: '<html>' }],
    ['timeout', 'timeout'],
  ])('a long outage (%s): fewer and fewer requests, one per attempt however many batches wait', async (_n, failure) => {
    // The same jitter in every run. Not a constant: batch ids are made of it too.
    let seed = 463;
    jest.spyOn(Math, 'random').mockImplementation(() => {
      seed = (seed * 16_807) % 2_147_483_647;
      return seed / 2_147_483_647;
    });
    const ride = await aRides();
    server.ingestFailure = failure;
    for (let i = 0; i < 6; i += 1) {
      await pass(31_000);
      await record(2);
    }
    await stop();
    expect(JSON.parse(world().mem.get('gps_outbox')!).length).toBeGreaterThanOrEqual(5);
    const stopped = server.batches.length;
    await pass(3_600_000);
    const at = server.batches.slice(stopped).map((b) => b.at);
    const gaps = at.slice(1).map((t, i) => t - at[i]!);
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(5_000);
    expect(gaps.at(-1)).toBeGreaterThanOrEqual(300_000);
    expect(at.length).toBeLessThan(20);
    expect(at.length).toBeGreaterThan(10); // but it does not give up
    expect(requestsTo('finalize')).toEqual([]);

    await back();
    await pass(310_000);
    expect(deliveredSeqs(ride)).toEqual(upTo(17));
    expect(server.finalized.has(ride)).toBe(true);
  });

  test.each<[string, (reply: Reply) => void, () => number]>([
    ['telemetry', (r) => void (server.ingestFailure = r), () => server.batches.length],
    ['the telemetry token', (r) => void (server.tokenFailure = r), () => requestsTo('telemetry-token').length],
    ['finishing', (r) => void (server.finalizeFailure = r), () => server.finalizeAt.length],
  ])('Retry-After of %s holds whatever wakes the app', async (_n, fail, asked) => {
    const ride = await aRides();
    fail({ status: 503, data: {}, headers: { 'retry-after': '900' } });
    await stop();
    expect(asked()).toBe(1);
    await back();
    for (let i = 0; i < 8; i += 1) {
      await networkEvent(false);
      await networkEvent(true);
      await env.act(async () => env.foreground());
      await pass(100_000);
    }
    await press(() => env.ride.handleGpsRecoveryPress());
    expect(asked()).toBe(1);
    expect(server.finalized.has(ride)).toBe(false);
    await pass(130_000);
    expect(deliveredSeqs(ride)).toEqual(upTo(5));
    expect(server.finalized.has(ride)).toBe(true);
  });

  test('a flapping network and reopening the app do not bring the attempts closer than 5 s', async () => {
    await aRides();
    server.ingestFailure = { status: 503, data: {} };
    await stop();
    const stopped = server.batches.length;
    for (let i = 0; i < 100; i += 1) {
      await networkEvent(false);
      await networkEvent(true);
      await env.act(async () => env.foreground());
      await pass(200);
    }
    expect(server.batches.length - stopped).toBeLessThanOrEqual(4);
    expect(server.batches.length - stopped).toBeGreaterThanOrEqual(2);
  });

  test('coverage coming back asks at once, not after the long gap', async () => {
    const ride = await aRides();
    offline();
    await stop();
    await pass(3_600_000);
    expect(phone().connected).toBe(false);
    await networkEvent(false);
    await coverage();
    await pass(6_000);
    expect(server.finalized.has(ride)).toBe(true);
  });

  test('a new ride starts meanwhile: the first is finished, the second keeps recording', async () => {
    const first = await aRides();
    server.ingestFailure = { status: 503, data: {} };
    await stop();
    await press(async () => expect(await env.ride.handleStartRide('BIKE')).toBe(true));
    const second = tracking()!.activityId!;
    await record(4);
    await pass(60_000);
    await back();
    await pass(300_000);
    expect(server.finalized.has(first)).toBe(true);
    expect(server.finalized.has(second)).toBe(false);
    expect(tracking()).toMatchObject({ activityId: second, isTracking: true });
    expect(env.ride.isRecording).toBe(true);
    await stop();
    expect(server.finalized.has(second)).toBe(true);
    expect([deliveredSeqs(first), deliveredSeqs(second)]).toEqual([upTo(5), upTo(4)]);
    expect(server.finalizeAt).toHaveLength(2);
  });

  test('B signs in meanwhile: nothing of A is sent until A is back, then without any action', async () => {
    const ride = await aRides();
    server.ingestFailure = { status: 503, data: {} };
    await stop();
    await logout();
    await login('b@x.pl');
    expect(shownUser()).toBe(2);
    await back();
    const sent = server.batches.length;
    await pass(1_200_000);
    expect(server.batches).toHaveLength(sent);
    expect(requestsTo(`/${ride}/`).filter((r) => r.user === 2)).toEqual([]);
    expect(env.ride.gpsRecoveryVisible).toBe(false);
    expect(queued()).toEqual([expect.objectContaining({ activity_id: ride, owner_user_id: 1 })]);

    await logout();
    server.ingestFailure = { status: 503, data: {} }; // also the delivery at sign-in fails
    await login('a@x.pl');
    await back();
    await pass(300_000);
    expect(deliveredSeqs(ride)).toEqual(upTo(5));
    expect(server.finalized.has(ride)).toBe(true);
    expect(requestsTo(`/${ride}/`).every((r) => r.user === 1)).toBe(true);
  });

  test('B signs in while a repeated request of A waits for its answer', async () => {
    const ride = await aRides();
    server.ingestFailure = { status: 503, data: {} };
    await stop();
    await back();
    const g = gate();
    server.ingestGate = g.wait;
    const sent = server.batches.length;
    await pass(12_000);
    expect(server.batches).toHaveLength(sent + 1);
    await logout();
    await login('b@x.pl');
    server.ingestGate = null;
    g.open();
    await pass(1_200_000);
    expect(requestsTo(`/${ride}/`).filter((r) => r.user === 2)).toEqual([]);
    expect(server.finalized.has(ride)).toBe(false);
    await logout();
    await login('a@x.pl');
    await pass(30_000);
    expect(server.finalized.has(ride)).toBe(true);
    expect(deliveredSeqs(ride)).toEqual(upTo(5));
  });

  test('the app is closed after STOP: opened again, it finishes the ride on its own', async () => {
    const ride = await aRides();
    server.ingestFailure = { status: 503, data: {} };
    await stop();
    await restart();
    await pass(60_000);
    expect(server.finalized.has(ride)).toBe(false);
    await back();
    await pass(300_000);
    expect(deliveredSeqs(ride)).toEqual(upTo(5));
    expect(server.finalized.has(ride)).toBe(true);
  });

  test('STOP without a confirmed account: sent only after the server confirms it', async () => {
    const ride = await aRides();
    offline();
    await restart();
    await press(() => env.ride.handleStopRide());
    server.ingestFailure = { status: 503, data: {} };
    server.profileFailure = { status: 503, data: {} };
    await coverage();
    const asked = server.requests.length;
    await pass(120_000);
    expect(server.requests.slice(asked).every((r) => r.path.includes('/users/profile/'))).toBe(true);
    server.profileFailure = null;
    await pass(65_000);
    expect(shownUser()).toBe(1);
    expect(server.finalized.has(ride)).toBe(false);
    await back();
    await pass(300_000);
    expect(deliveredSeqs(ride)).toEqual(upTo(5));
    expect(server.finalized.has(ride)).toBe(true);
  });

  test('a batch delivered while another pass was waiting is not sent again', async () => {
    const ride = await aRides();
    server.ingestFailure = { status: 503, data: {} };
    await pass(31_000); // the first five points are now a stored batch
    server.ingestFailure = null;
    server.batches = [];
    await record(3);
    await press(() =>
      // The second pass lists both batches, then waits behind the newer one.
      Promise.all([env.gps.uploadBufferSnapshot(), env.gps.processGpsOutbox()]),
    );
    expect(server.batches).toHaveLength(2);
    expect(deliveredSeqs(ride)).toEqual(upTo(8));
  });

  test('a batch on its way is not sent again by a new ride, the timer or reopening the app', async () => {
    const first = await aRides();
    const g = gate();
    server.ingestGate = g.wait;
    const stopping = env.ride.handleStopRide();
    await settle();
    expect(server.batches).toHaveLength(1);
    await press(async () => expect(await env.ride.handleStartRide('BIKE')).toBe(true));
    await pass(65_000);
    await env.act(async () => env.foreground());
    await pass(1_000);
    server.ingestGate = null;
    g.open();
    await env.act(async () => void (await stopping));
    await pass(65_000);
    expect(server.batches.filter((b) => b.ride === first)).toHaveLength(1);
    expect(deliveredSeqs(first)).toEqual(upTo(5));
    expect(server.finalized.has(first)).toBe(true);
    expect(server.finalizeAt).toHaveLength(1);
  });
});
