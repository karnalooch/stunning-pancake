/* eslint-env jest */
/**
 * Restart during a ride without coverage (#461). Everything of the app is real:
 * both hooks (wired as in AppRoot), apiClient, authSession, authTokenStorage and
 * the GPS pipeline. Faked: the network (axios adapter), the keystore, the
 * encrypted store and the native GPS. Time is faked, so waiting is explicit.
 */
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import type { TrackingState } from '../../src/services/gpsSyncStorage';
import { resetWorld, SEQ_BLOCK, world } from '../services/support/gpsWorld';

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
    fetch: async () => {
      const { connected } = (globalThis as unknown as { __phone461: Phone }).__phone461;
      return { isConnected: connected, isInternetReachable: connected };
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
// The files stay when the process dies; the shared mock would lose them with its module.
jest.mock('react-native-mmkv', () => {
  const files = () => (globalThis as unknown as { __phone461: Phone }).__phone461.files;
  return {
    existsMMKV: (id: string) => files().has(id),
    deleteMMKV: (id: string) => files().delete(id),
    createMMKV: ({ id }: { id: string }) => {
      const file = () => files().get(id) ?? files().set(id, new Map()).get(id)!;
      return {
        getString: (key: string) => file().get(key),
        set: (key: string, value: string) => void file().set(key, value),
        remove: (key: string) => file().delete(key),
        clearAll: () => file().clear(),
        getAllKeys: () => [...file().keys()],
        contains: (key: string) => file().has(key),
        encrypt: () => undefined,
      };
    },
  };
});
jest.mock('expo-crypto', () => ({ getRandomBytesAsync: async (size: number) => new Uint8Array(size).fill(7) }));
jest.mock('expo-location', () => require('../services/support/gpsWorld').factories.location());
jest.mock('expo-task-manager', () => require('../services/support/gpsWorld').factories.taskManager());
jest.mock('../../src/services/gpsEncryptedStorage', () => {
  const store = require('../services/support/gpsWorld').factories.encryptedStorage();
  return {
    ...store,
    getGpsStorage: () =>
      (globalThis as unknown as { __phone461: Phone }).__phone461.storeLost ? null : store.getGpsStorage(),
    initializeGpsStorage: async () => {
      const { storeGate, storeLost } = (globalThis as unknown as { __phone461: Phone }).__phone461;
      if (storeGate) await storeGate;
      return storeLost ? null : store.getGpsStorage();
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
    googleLoginUrl: () => 'https://server.test/google',
  },
}));
jest.mock('../../src/services/PushNotificationService', () => ({ registerDevicePushToken: async () => undefined }));
jest.mock('../../src/bootstrap/storage', () => ({
  getAppStorage: () => {
    const { appStore } = (globalThis as unknown as { __phone461: Phone }).__phone461;
    return {
      getString: (key: string) => appStore.get(key),
      set: (key: string, value: string) => void appStore.set(key, value),
      delete: (key: string) => void appStore.delete(key),
    };
  },
  isOnboardingCompleteForUser: () => !(globalThis as { __notOnboarded?: boolean }).__notOnboarded,
  isOnboardingCompleteGlobal: () => true,
  setOnboardingCompleteForUser: () => undefined,
  setOnboardingCompleteGlobal: () => undefined,
}));
jest.mock('../../src/game/progression', () => ({ recordRideComplete: jest.fn() }));
jest.mock('../../src/game/quests', () => ({ syncRideQuestProgress: jest.fn() }));
jest.mock('../../src/features/ride/controller/applyRideCompletionEffects', () => ({
  applyDurableRideCompletionEffects: () => undefined,
}));
// WorkManager is native; here only the answers of the runs of its task are kept (#758).
jest.mock('../../src/services/rideDeliveryWork', () => ({
  RIDE_DELIVERY_TASK: '4velo-ride-delivery',
  scheduleRideDelivery: () => undefined,
  cancelRideDelivery: () => undefined,
  reportRideDeliveryRun: (runId: string, done: boolean) =>
    (globalThis as unknown as { __phone461: Phone }).__phone461.runs.push(`${runId}:${done}`),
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
  /** The encrypted GPS store does not open. */
  storeLost?: boolean;
  oauth: { access: string; refresh: string } | null;
  logged: string[];
  /** The ordinary store of the app, with the saved history in it. */
  appStore: Map<string, string>;
  /** The MMKV files by their id: here only the kept history is in one. */
  files: Map<string, Map<string, string>>;
  /** What the runs of the WorkManager task answered: `<run>:<nothing waits>`. */
  runs: string[];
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
  /** Answer to the question for the history. */
  historyFailure: null as Failure | null,
  finalizeFailure: null as Failure | null,
  /** Awaited by telemetry batches before they are answered. */
  ingestGate: null as Promise<void> | null,
  /** Every telemetry batch that reached the server: its id and the (fake) time. */
  batches: [] as { id: string; ride: number; at: number }[],
  finalizeAt: [] as number[],
  /** The end of this ride is always answered 409. */
  finalizeRefused: null as number | null,
  /** A server from before #443 refuses every ride without points. */
  knowsNoPoints: true,
  /** This one batch is answered 422, always. */
  refusedBatch: null as string | null,
  tokenFailure: null as Failure | null,
  /** Awaited by profile requests before they are answered. */
  profileGate: null as Promise<void> | null,
  loginGate: null as Promise<void> | null,
  requests: [] as { method: string; path: string; user: number | null }[],
  nextRide: 501,
  /** One ride per account and request ID, falling back to start time for old clients. */
  rideByRequest: new Map<string, number>(),
  /** The ride is created, but the answer never arrives. */
  createReplyLost: false,
  /** Awaited by a ride create before it is answered. */
  createGate: null as Promise<void> | null,
  owners: new Map<number, number>(),
  points: new Map<number, number[]>(),
  finalized: new Map<number, { end_time: string; distance: number; ride_seconds?: number; elevation_gain_m?: number }>(),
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
    if (body.client_batch_id === server.refusedBatch) return { status: 422, data: {} };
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
  if (!ride && body.start_time === undefined) return server.historyFailure ?? { status: 200, data: [] };
  if (!ride) {
    const request = `${user}:${body.client_request_id || `start:${body.start_time}`}`;
    const id = server.rideByRequest.get(request) ?? server.nextRide++;
    server.rideByRequest.set(request, id);
    server.owners.set(id, user);
    if (server.createGate) await server.createGate;
    if (server.createReplyLost) return 'timeout';
    // The real server answers with the ride it made, and its start_time (#788).
    return { status: 201, data: { id, start_time: body.start_time } };
  }
  if (server.owners.get(ride) !== user) return { status: 404, data: {} };
  if (path.includes('telemetry-token')) {
    if (server.tokenFailure) return server.tokenFailure;
    return { status: 200, data: { token: `t:${ride}`, expires_at: '', audience: 'telemetry', activity_id: ride } };
  }
  if (path.includes('finalize')) {
    server.finalizeAt.push(Date.now());
    if (server.finalizeFailure) return server.finalizeFailure;
    if (ride === server.finalizeRefused) return { status: 409, data: {} };
    const has = (server.points.get(ride) ?? []).length > 0;
    if (body.no_points && has) return { status: 409, data: { code: 'points_exist' } };
    if (!has && !(server.knowsNoPoints && body.no_points === true)) {
      return { status: 409, data: { code: 'telemetry_not_ready' } };
    }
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
  cache: typeof import('../../src/services/OfflineCacheService').OfflineCacheService;
  api: typeof import('../../src/services/api').ActivityService;
  act: typeof import('react-test-renderer').act;
  unmount: () => void;
  foreground: () => void;
  openUrl: () => void;
  messages: string[];
  /** The same messages with their text. */
  edges: { title: string; message: string; variant: string }[];
  /** The message that is on the screen now. */
  edge: { title: string; message: string } | null;
  /** Whether a ride was on the screen at each render. */
  shown: boolean[];
  /** What a recording rider was told at each render. */
  hud: { alarm: boolean; bar: boolean; gps: boolean }[];
  /** When the unsent flag was up: the ride open on the screen, or already ended. */
  flagged: ('ride' | 'ended')[];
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

/** `reset: false` keeps the process: what already runs in it (a task) goes on. */
async function launch({ reset = true } = {}): Promise<void> {
  if (reset) jest.resetModules();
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
  jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  jest.spyOn(Linking, 'addEventListener').mockImplementation(((_: string, cb: (e: { url: string }) => void) => {
    urls.push(cb);
    return { remove: () => undefined };
  }) as never);
  const React = require('react') as typeof import('react');
  const TestRenderer = require('react-test-renderer') as typeof import('react-test-renderer');
  const { useRideLifecycle } = require('../../src/bootstrap/useRideLifecycle');
  const { useAuthSession } = require('../../src/bootstrap/useAuthSession');
  const messages: string[] = [];
  const edges: Env['edges'] = [];
  const shown: boolean[] = [];
  const hud: Env['hud'] = [];
  const flagged: Env['flagged'] = [];
  const next = {
    gps: require('../../src/services/GpsSyncManager'),
    svc: require('../../src/services/rideSessionService'),
    cache: require('../../src/services/OfflineCacheService').OfflineCacheService,
    api: require('../../src/services/api').ActivityService,
    act: TestRenderer.act,
    messages,
    edges,
    shown,
    hud,
    flagged,
    foreground: () => [...appState].forEach((cb) => cb('active')),
    openUrl: () => urls.forEach((cb) => cb({ url: 'velo://oauth' })),
  } as unknown as Env;
  /* eslint-enable @typescript-eslint/no-require-imports */
  const options = {
    onEdgeMessage: (m: Env['edges'][number] | null) => {
      next.edge = m;
      if (!m) return;
      messages.push(m.title);
      edges.push(m);
    },
    onStartRideError: (m: string | null) => void (m && messages.push(m)),
  };
  function Harness() {
    const ride = useRideLifecycle(options);
    const auth = useAuthSession(ride.onUserSessionReady, ride.onOfflineAccount);
    next.ride = ride;
    next.auth = auth;
    shown.push(ride.isRecording);
    if (ride.isRecording) hud.push({ alarm: ride.gpsRecoveryVisible, bar: ride.unsentPoints > 0, gps: ride.gpsSignal });
    if (ride.gpsRecoveryVisible) flagged.push(ride.isRecording && !ride.rideStopping ? 'ride' : 'ended');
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
/** A link with working credentials of B opens the app. */
const openLink = () =>
  env.act(async () => {
    phone().oauth = issue(2);
    env.openUrl();
    await tick();
  });
async function logout() {
  await env.act(async () => env.auth.handleLogout());
  await settle();
}
/** The kept history as the signed-in account sees it, and whose histories are on the phone at all. */
const keptIds = async () => (await env.cache.loadHistory())?.items.map((item) => item.id) ?? null;
const keptEntries = () => [...(phone().files.get('history-encrypted-v1')?.keys() ?? [])];
let clock = 1_900_000_000_000;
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
  JSON.parse(world().mem.get('tracking_state') ?? 'null') as TrackingState | null;
const queued = () =>
  JSON.parse(world().mem.get('pending_finalizations') ?? '[]') as {
    activity_id: number; owner_user_id: number; end_time: string; distance_m: number; ride_seconds?: number; elevation_gain_m?: number;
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
/** Numbers inside their blocks: a block begins after a restart of the app (#542). */
const placesOf = (ride: number) => deliveredSeqs(ride).map((seq) => seq % SEQ_BLOCK);

let fixes = 0;
/** The phone reports one position, now. */
const fix = (coords: Record<string, number> = {}, at = Date.now()) =>
  env.act(async () => {
    fixes += 1;
    await world().taskHandler!({
      data: {
        locations: [{
          coords: { latitude: 52.123456 + fixes * 0.0002, longitude: 21, altitude: 100, speed: 4, accuracy: 5, ...coords },
          timestamp: at,
        }],
      },
    });
  });
/** Riding for so many seconds, with a position every five. */
async function rideFor(seconds: number, clockAheadMs = 0) {
  for (let s = 0; s < seconds; s += 5) {
    await pass(5_000);
    await fix({}, Date.now() - clockAheadMs);
  }
}
/** A is signed in and has just started; no position yet. */
async function aStarts(): Promise<number> {
  await login('a@x.pl');
  await press(async () => expect(await env.ride.handleStartRide('BIKE')).toBe(true));
  return tracking()!.activityId!;
}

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
  // The most open build: the link itself has to be refused, not only the buttons hidden.
  process.env.EXPO_PUBLIC_SOCIAL_LOGIN = 'true';
  resetWorld();
  server = fresh();
  (globalThis as unknown as { __phone461: Phone }).__phone461 = {
    keystore: new Map(), netListeners: new Set(), connected: true, readGate: null, storeGate: null, oauth: null,
    logged: [], appStore: new Map(), files: new Map(), runs: [],
  };
  await launch();
});
afterEach(() => {
  kill();
  delete process.env.EXPO_PUBLIC_SOCIAL_LOGIN;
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

  test('starting a new ride without coverage starts it on the phone (#796), under a number of its own', async () => {
    await aRides();
    offline();
    await restart();
    await press(() => env.ride.handleStopRide());
    await press(async () => expect(await env.ride.handleStartRide('BIKE')).toBe(true));
    expect(env.ride.isRecording).toBe(true);
    expect(tracking()).toMatchObject({ isTracking: true, userId: 1 });
    expect(tracking()!.activityId).toBeLessThan(0);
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
    expect(server.finalized.get(ride)).toEqual({
      end_time: stop.end_time,
      distance: stop.distance_m,
      ride_seconds: stop.ride_seconds,
      elevation_gain_m: stop.elevation_gain_m,
    });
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
    expect(placesOf(ride)).toEqual([...upTo(5), ...upTo(3)]);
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
    expect([signedIn(), shownUser(), env.ride.isRecording, env.ride.liveDistanceKm]).toEqual([true, 2, false, 0]);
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

  test('has a sign-in link opened while the ride of A is shown offline: A and the ride stay', async () => {
    const ride = await aRides();
    offline();
    await restart();
    expect(env.ride.isRecording).toBe(true);
    server.down = null;
    await openLink();
    await pass(120_000);
    expect([signedIn(), shownUser(), env.ride.isRecording]).toEqual([true, 1, true]);
    expect(tracking()).toMatchObject({ activityId: ride, userId: 1, isTracking: true });
    expect(phone().keystore.get(ACCESS)).toMatch(/^a:1/);
    expect(server.requests.filter((r) => r.user === 2)).toEqual([]);
  });

  test('is remembered while the ride of A is being recorded: not shown and not touched', async () => {
    const ride = await aRides();
    phone().keystore.set(ACCOUNT, '2');
    offline();
    await restart();
    expect([signedIn(), shownUser(), env.ride.isRecording]).toEqual([false, null, false]);
    expect(tracking()).toMatchObject({ activityId: ride, userId: 1, isTracking: true });
  });

  test('is remembered and the store does not open: nobody knows whose ride is recorded, so it stays locked', async () => {
    const ride = await aRides();
    phone().keystore.set(ACCOUNT, '2');
    offline();
    phone().storeLost = true;
    await restart();
    expect([signedIn(), shownUser(), env.gps.getActiveGpsOwner()]).toEqual([false, null, null]);
    phone().storeLost = false;
    await record(2);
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

describe('6. no unfinished ride', () => {
  /** Signed in, on Today, without the ride screen. */
  const onToday = () => [loading(), signedIn(), shownUser(), env.auth.auth.isOfflineRide.get(), env.ride.isRecording];
  const TODAY_OF_A = [false, true, 1, false, false];

  test('without coverage the account stays signed in; with coverage back the server confirms it once', async () => {
    await login('a@x.pl');
    offline();
    await restart();
    expect(onToday()).toEqual(TODAY_OF_A);
    expect(env.auth.auth.isOnboarded.get()).toBe(true);
    await pass(30_000);
    await coverage();
    await pass(6_000);
    expect(onToday()).toEqual(TODAY_OF_A);
    expect(env.auth.auth.user.get()?.username).toBe('u1');
    const asked = profiles();
    await pass(300_000);
    expect(profiles()).toBe(asked);
  });

  test('also when the access token expired and the refresh gets no answer', async () => {
    await login('a@x.pl');
    server.validAccess.clear();
    server.refreshFailure = 'timeout';
    await restart();
    expect(onToday()).toEqual(TODAY_OF_A);
    server.refreshFailure = null;
    await pass(12_000);
    expect(env.auth.auth.user.get()?.username).toBe('u1');
  });

  test('a ride that waits to be sent is said, and sent once the server answers', async () => {
    const ride = await aRides();
    offline();
    await env.act(async () => void env.ride.handleStopRide());
    await pass(2_000);
    expect(queued().map((e) => e.activity_id)).toEqual([ride]);
    await restart();
    expect(onToday()).toEqual(TODAY_OF_A);
    expect(env.ride.gpsRecoveryVisible).toBe(true);
    await press(() => env.ride.handleGpsRecoveryPress());
    expect([env.edge?.title, env.ride.gpsRecoveryVisible]).toEqual([expect.any(String), true]);
    expect(queued().map((e) => e.activity_id)).toEqual([ride]);
    await coverage();
    await pass(10_000);
    expect(deliveredSeqs(ride)).toEqual(upTo(5));
    expect(server.finalized.has(ride)).toBe(true);
    expect(env.ride.gpsRecoveryVisible).toBe(false);
  });

  test('a new ride without coverage starts on the phone (#796): nothing is asked of the server, later it is numbered and sent', async () => {
    await login('a@x.pl');
    offline();
    await restart();
    await press(async () => expect(await env.ride.handleStartRide('BIKE')).toBe(true));
    expect(tracking()!.activityId).toBeLessThan(0);
    expect(world().mem.get('pending_sessions')).toBeUndefined();
    await record(3);
    await press(() => env.ride.handleStopRide());
    await coverage();
    await pass(10_000);
    // One ride, closed once, on the server.
    expect(server.finalized.size).toBe(1);
    expect(server.owners.size).toBe(1);
    const [served] = [...server.finalized.keys()];
    expect(served).toBeGreaterThan(0);
    expect(deliveredSeqs(served!)).toEqual(upTo(3));
  });

  describe('what Start says when no ride can be made on the phone', () => {
    const failWith = async (make: () => Error) => {
      await login('a@x.pl');
      jest.spyOn(env.svc, 'startRideSession').mockRejectedValue(make());
      await press(async () => expect(await env.ride.handleStartRide('BIKE')).toBe(false));
      return env.messages.at(-1);
    };

    test('the phone could not keep the ride: "Nie udało się rozpocząć jazdy", not "needs the internet"', async () => {
      const message = await failWith(() => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { LocalRideNotSavedError } = require('../../src/services/rideActions');
        return new LocalRideNotSavedError();
      });
      expect(message).toBe('Nie udało się rozpocząć jazdy');
    });

    test.each([
      ['the phone says it is offline', false, 'Do rozpoczęcia jazdy potrzebny jest internet. Jazda zaczęta w zasięgu zapisuje się dalej także bez niego.'],
      ['the network works, the server does not answer', true, 'Nie ma jeszcze odpowiedzi serwera, spróbuj za chwilę.'],
    ])('no active owner of the GPS, %s: the old message', async (_n, connected, expected) => {
      phone().connected = connected;
      const message = await failWith(() => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { NetworkAppError } = require('../../src/services/appError');
        return new NetworkAppError('no connection');
      });
      expect(message).toBe(expected);
    });
  });

  test('the connection is lost after signing in: Start starts on the phone (a server that does not answer, 5xx: rideStartOffline)', async () => {
    await login('a@x.pl');
    offline();
    await press(async () => expect(await env.ride.handleStartRide('BIKE')).toBe(true));
    expect(tracking()!.activityId).toBeLessThan(0);
  });

  test.each<[string, Failure]>([
    ['503', { status: 503, data: {} }],
    ['no answer', 'timeout'],
  ])('the network works, but the server does not confirm the account (%s): Start starts on the phone, and again without the network', async (_n, failure) => {
    await login('a@x.pl');
    server.down = failure;
    await restart();
    expect(onToday()).toEqual(TODAY_OF_A);
    const start = () => press(async () => expect(await env.ride.handleStartRide('BIKE')).toBe(true));
    await start();
    expect(tracking()!.activityId).toBeLessThan(0);
    await press(() => env.ride.handleStopRide());
    phone().connected = false;
    await start();
    expect(tracking()!.activityId).toBeLessThan(0);
  });

  test('a slow answer (7 s) is waited for: a ride can be started at once', async () => {
    await login('a@x.pl');
    const g = gate();
    server.profileGate = g.wait;
    await restart();
    await pass(7_000);
    expect([loading(), signedIn()]).toEqual([true, false]);
    g.open();
    await settle();
    expect(onToday()).toEqual(TODAY_OF_A);
    await press(async () => expect(await env.ride.handleStartRide('BIKE')).toBe(true));
  });

  test('a network that hangs: Today with the waiting ride after 10 s, confirmed by itself later', async () => {
    const ride = await aRides();
    offline();
    await env.act(async () => void env.ride.handleStopRide());
    await pass(2_000);
    server.down = null;
    phone().connected = true;
    server.profileGate = gate().wait;
    await restart();
    await pass(9_000);
    expect(loading()).toBe(true);
    await pass(1_500);
    expect(onToday()).toEqual(TODAY_OF_A);
    expect(env.ride.gpsRecoveryVisible).toBe(true);
    server.profileGate = null;
    await pass(12_000);
    expect(env.auth.auth.user.get()?.username).toBe('u1');
    expect(server.finalized.has(ride)).toBe(true);
  });

  test.each(['at launch', 'after a start without coverage'])('the server refuses %s: the login screen', async (when) => {
    await login('a@x.pl');
    if (when !== 'at launch') {
      offline();
      await restart();
      expect(signedIn()).toBe(true);
    }
    server.validAccess.clear();
    server.refreshFailure = REFUSED;
    if (when === 'at launch') await restart();
    else {
      await coverage();
      await pass(6_000);
    }
    expect([loading(), signedIn(), shownUser(), env.gps.getActiveGpsOwner()]).toEqual([false, false, null, null]);
    expect(phone().keystore.has(ACCESS)).toBe(false);
    const asked = profiles();
    await pass(120_000);
    expect(profiles()).toBe(asked);
  });

  test('a stopped ride of A that waits is not told to B', async () => {
    const ride = await aRides();
    server.ingestFailure = { status: 503, data: {} };
    await press(() => env.ride.handleStopRide());
    await logout();
    await login('b@x.pl');
    offline();
    await restart();
    expect([shownUser(), env.ride.gpsRecoveryVisible, env.ride.rideFinishState]).toEqual([2, false, null]);
    server.ingestFailure = null;
    await coverage();
    await pass(60_000);
    expect(requestsTo(`sessions/${ride}`).filter((r) => r.user === 2)).toEqual([]);
    expect(queued().map((e) => e.activity_id)).toEqual([ride]);
  });

  test('closed before the first steps were finished: they come first, also without coverage', async () => {
    await login('a@x.pl');
    offline();
    (globalThis as { __notOnboarded?: boolean }).__notOnboarded = true;
    try {
      await restart();
      expect([signedIn(), env.auth.auth.isOnboarded.get()]).toEqual([true, false]);
    } finally {
      delete (globalThis as { __notOnboarded?: boolean }).__notOnboarded;
    }
  });

  test('A without coverage signs out, then B without coverage: nothing of A is left for B', async () => {
    const ride = await aRides();
    env.cache.setHistory([{ id: ride, type: 'BIKE' }] as never, env.cache.currentOwner());
    offline();
    await env.act(async () => void env.ride.handleStopRide());
    await pass(2_000);
    await restart();
    expect(onToday()).toEqual(TODAY_OF_A);
    expect([await keptIds(), env.ride.gpsRecoveryVisible]).toEqual([[ride], true]);
    await logout();
    expect([...phone().appStore.keys(), ...keptEntries()]).toEqual([]);

    await coverage();
    await login('b@x.pl');
    offline();
    await restart();
    expect(onToday()).toEqual([false, true, 2, false, false]);
    expect([await keptIds(), env.ride.gpsRecoveryVisible, env.ride.rideFinishState]).toEqual([null, false, null]);
    expect([...phone().appStore.keys(), ...keptEntries()]).toEqual([]);
    expect(queued().map((e) => [e.activity_id, e.owner_user_id])).toEqual([[ride, 1]]); // it waits for A
  });

  test('signed out without coverage: nobody comes back', async () => {
    await login('a@x.pl');
    offline();
    await restart();
    await logout();
    await coverage();
    await pass(120_000);
    expect([signedIn(), shownUser()]).toEqual([false, null]);
    await restart();
    expect(signedIn()).toBe(false);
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
    expect(placesOf(ride)).toEqual([...upTo(5), ...upTo(2)]);
  });

  test('signing in by hand wins over the stored session that is being restored', async () => {
    await login('a@x.pl');
    phone().keystore.delete(ACCOUNT); // an older version: the login screen is shown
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
    phone().keystore.delete(ACCOUNT); // an older version: the login screen is shown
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
  /** A link with the credentials of B opens while `g` keeps the offline start of A waiting. */
  async function linkDuring(g: ReturnType<typeof gate>, release: () => void) {
    server.down = null;
    await openLink();
    await env.act(async () => {
      release();
      g.open();
      await tick();
    });
    await settle();
    expect([signedIn(), shownUser(), env.gps.getActiveGpsOwner()]).toEqual([true, 1, 1]);
    expect([loading(), env.ride.isRecording]).toEqual([false, true]);
    expect(tracking()).toMatchObject({ userId: 1, isTracking: true });
    expect(server.requests.filter((r) => r.user === 2)).toEqual([]);
  }

  test('a link is not read while the remembered account is being read', async () => {
    await aRides();
    offline();
    const g = gate();
    phone().readGate = { key: ACCOUNT, wait: g.wait };
    await restart();
    await linkDuring(g, () => (phone().readGate = null));
  });

  test('a link is not read while the ride is being looked up', async () => {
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

  test('a link is not read while the ride is being restored', async () => {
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

describe('sign-in by link', () => {
  const tapGoogle = () => env.act(async () => env.auth.openSocialLogin('google'));

  test('answers a sign-in started here', async () => {
    await tapGoogle();
    await openLink();
    expect([signedIn(), shownUser()]).toEqual([true, 2]);
  });

  const ignored: [string, () => Promise<unknown>][] = [
    ['nothing was started here', async () => undefined],
    ['the build does not offer it', async () => {
      delete process.env.EXPO_PUBLIC_SOCIAL_LOGIN;
      await tapGoogle();
    }],
    ['it comes much later', async () => {
      await tapGoogle();
      jest.setSystemTime(Date.now() + 11 * 60_000);
    }],
    ['the clock was set back', async () => {
      await tapGoogle();
      jest.setSystemTime(Date.now() - 60_000);
    }],
    ['one was already used', async () => {
      await tapGoogle();
      await openLink();
      await logout();
    }],
    ['the app was started again', async () => {
      await tapGoogle();
      await restart();
    }],
  ];
  test.each(ignored)('is ignored when %s', async (_n, before) => {
    await before();
    const asked = server.requests.length;
    await openLink();
    expect([signedIn(), shownUser(), phone().keystore.has(ACCESS)]).toEqual([false, null, false]);
    expect(server.requests).toHaveLength(asked);
  });

  test('is ignored when somebody signed in by hand in the meantime', async () => {
    await tapGoogle();
    await login('a@x.pl');
    await openLink();
    expect([signedIn(), shownUser()]).toEqual([true, 1]);
    expect(phone().keystore.get(ACCESS)).toMatch(/^a:1/);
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
  /** The summary comes soon; the sending begun by STOP keeps trying for a while on its own (#658). */
  async function stop() {
    let done = false;
    let shownAfterMs = 0;
    const tracking = jest.spyOn(env.gps.GpsSyncManager.prototype, 'stopTracking');
    const pressed = env.act(async () => {
      const stopping = env.ride.handleStopRide().then(async () => {
        shownAfterMs = Date.now() - from;
        await (await tracking.mock.results[0]!.value).sending;
        done = true;
      });
      const from = Date.now();
      for (let i = 0; i < 400 && !done; i += 1) {
        await jest.advanceTimersByTimeAsync(1000);
        await tick(3);
      }
      await stopping;
    });
    await pressed;
    tracking.mockRestore();
    expect(shownAfterMs).toBeLessThanOrEqual(2_000);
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
    expect(env.gps.hasRideWaitingToBeSent(1)).toBe(true); // what the open summary asks about (#476)
    expect(env.gps.hasRideWaitingToBeSent(2)).toBe(false);

    await back();
    await pass(300_000);
    expect(deliveredSeqs(ride)).toEqual(upTo(5));
    expect(server.finalized.get(ride)).toEqual({
      end_time: queuedStop.end_time,
      distance: queuedStop.distance_m,
      ride_seconds: queuedStop.ride_seconds,
      elevation_gain_m: queuedStop.elevation_gain_m,
    });
    expect(queued()).toEqual([]);
    expect(JSON.parse(world().mem.get('gps_outbox') ?? '[]')).toEqual([]);
    expect(env.ride.gpsRecoveryVisible).toBe(false);
    expect(env.gps.hasRideWaitingToBeSent(1)).toBe(false);

    const asked = server.requests.length;
    await pass(1_200_000);
    expect(server.requests.length).toBe(asked); // nothing left: no more requests
    expect(server.finalizeAt).toHaveLength(1);
  });

  test('a gap before a restart is in the summary apart and not in the distance sent (#497)', async () => {
    await aStarts();
    await rideFor(20);
    await restart();
    await pass(240_000);
    fixes += 32; // about 0.7 km further
    await rideFor(10);
    await pass(5_000); // the screen shows the last position
    server.down = 'offline';
    await stop();
    const { distanceKm, unrecordedKm } = env.ride.rideFinishState!.summary!;
    expect(unrecordedKm).toBeCloseTo(0.734, 2);
    expect(env.ride.rideFinishState!.summary!.unrecordedS).toBeGreaterThan(90);
    expect(distanceKm).toBeCloseTo(4 * 0.0222, 2);
    expect(queued()[0]!.distance_m).toBeCloseTo(distanceKm * 1000, 3);
  });

  describe('the summary, the record and the history have the distance of the same moment (#864)', () => {
    /** STOP with the network gone; the ride goes to the server later. */
    const stopAndCompare = async (ride: number) => {
      const screen = { distanceKm: env.ride.liveDistanceKm, unrecordedKm: env.ride.unrecordedKm };
      offline();
      await stop();
      const { distanceKm, unrecordedKm, unrecordedS } = env.ride.rideFinishState!.summary!;
      expect(distanceKm * 1000).toBeCloseTo(queued()[0]!.distance_m, 6);
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const gap = () => (require('../../src/services/rideGaps') as typeof import('../../src/services/rideGaps')).getRideGap(ride);
      expect(unrecordedKm! * 1000).toBeCloseTo(gap().metres, 6);
      await back();
      await pass(300_000);
      expect((server.finalized.get(ride) as { distance: number }).distance / 1000).toBeCloseTo(distanceKm, 6);
      expect(gap().metres / 1000).toBeCloseTo(unrecordedKm!, 6);
      return { screen, distanceKm, unrecordedKm, unrecordedS, gapS: gap().seconds };
    };

    test('a point came right before STOP, the screen does not show it yet', async () => {
      const ride = await aStarts();
      await rideFor(20);
      await pass(5_000);
      await fix();
      const { screen, distanceKm, unrecordedKm } = await stopAndCompare(ride);
      expect(screen.distanceKm).toBeCloseTo(3 * 0.0222, 3);
      expect(distanceKm).toBeCloseTo(4 * 0.0222, 3);
      expect(unrecordedKm).toBe(0);
    });

    test('the first position after a gap waits (#876) and STOP records it', async () => {
      const ride = await aStarts();
      await rideFor(20);
      await pass(240_000);
      fixes += 32; // about 0.7 km further
      await fix();
      await pass(5_000);
      expect(JSON.parse(world().mem.get('tracking_state')!).heldPosition).toBeDefined();
      const { screen, distanceKm, unrecordedKm, unrecordedS, gapS } = await stopAndCompare(ride);
      expect(screen.unrecordedKm).toBe(0);
      expect(unrecordedKm).toBeCloseTo(33 * 0.0222, 2);
      expect(distanceKm).toBeCloseTo(3 * 0.0222, 3);
      expect([unrecordedS, gapS]).toEqual([240, 240]);
    });

    test('STOP before an accurate position', async () => {
      const ride = await aStarts();
      for (let i = 0; i < 3; i += 1) {
        await pass(5_000);
        await fix({ accuracy: 40 });
      }
      await pass(5_000);
      const { screen, distanceKm } = await stopAndCompare(ride);
      expect(screen.distanceKm).toBe(0);
      expect(distanceKm).toBeCloseTo(2 * 0.0222, 3);
    });
  });

  describe('a ride without a single point (#443)', () => {
    const END = '2030-03-17T17:50:00.000Z';
    /** What 0.3.16 leaves on the phone after such a ride. */
    const leftBy0316 = (ride: number, extra: Record<string, string> = {}) => {
      server.owners.set(ride, 1);
      const left = {
        pending_finalizations: JSON.stringify([
          { activity_id: ride, distance_m: 0, attempts: 40, end_time: END, ride_seconds: 20, elevation_gain_m: 0, owner_user_id: 1 },
        ]),
        tracking_state: JSON.stringify({ isTracking: false, isPaused: false, activityId: ride, userId: 1 }),
        ...extra,
      };
      for (const [key, value] of Object.entries(left)) world().mem.set(key, value);
    };

    test('it ends like any other, and the next one does not wait for it', async () => {
      const empty = await aStarts();
      await pass(20_000);
      await stop();
      expect(server.finalized.get(empty)).toMatchObject({ distance: 0, no_points: true });
      expect(env.ride.rideFinishState).toMatchObject({ kind: 'durable-success' });
      expect([queued(), env.ride.gpsRecoveryVisible]).toEqual([[], false]);
    });

    test('one waiting on the phone since 0.3.16 ends by itself after the update', async () => {
      leftBy0316(777);
      await login('a@x.pl');
      await pass(30_000);
      expect(server.finalized.get(777)).toEqual({
        end_time: END, distance: 0, ride_seconds: 20, elevation_gain_m: 0, no_points: true,
      });
      expect([queued(), env.gps.hasRideWaitingToBeSent(1)]).toEqual([[], false]);
    });

    test('an older server: it waits as before, and ends once the server is new', async () => {
      server.knowsNoPoints = false;
      const empty = await aStarts();
      await stop();
      await pass(600_000);
      expect(queued().map((e) => e.activity_id)).toEqual([empty]);
      server.knowsNoPoints = true;
      await pass(310_000);
      expect(server.finalized.has(empty)).toBe(true);
    });

    test('a batch still waits on the phone: the end is not even asked for', async () => {
      const ride = await aRides();
      server.ingestFailure = { status: 503, data: {} };
      expect(env.gps.isRideWaitingToBeSent(ride)).toBe(true); // points alone are enough
      await stop();
      await pass(60_000);
      expect(requestsTo('finalize')).toEqual([]);
      server.ingestFailure = null;
      await pass(310_000);
      expect(server.finalized.get(ride)).not.toHaveProperty('no_points');
    });

    test.each([
      ['a number was given', { gps_point_seq_state: '{"777":5}' }],
      ['the note about the numbers is damaged', { gps_point_seq_state: '{"777":' }],
      ['the note about this ride is empty', { gps_point_seq_state: '{"777":null}' }],
      ['the note about this ride is not a number', { gps_point_seq_state: '{"777":"5"}' }],
      ['there is a distance', {
        pending_finalizations: JSON.stringify([{ activity_id: 777, distance_m: 40, attempts: 1, end_time: END, owner_user_id: 1 }]),
      }],
    ])('never said when %s', async (_name, extra) => {
      leftBy0316(777, extra as Record<string, string>);
      await login('a@x.pl');
      await pass(60_000);
      expect(server.finalizeAt.length).toBeGreaterThan(2);
      expect(server.finalized.has(777)).toBe(false);
      expect(queued().map((e) => e.activity_id)).toEqual([777]);
    });
  });

  test('a ride the server refuses for good says nothing about the next one (#443)', async () => {
    const refused = await aRides();
    server.finalizeRefused = refused;
    await stop();
    await press(async () => expect(await env.ride.handleStartRide('BIKE')).toBe(true));
    await record(3);
    const next = tracking()!.activityId!;
    await stop();
    expect(env.ride.rideFinishState).toMatchObject({ rideId: next });
    expect(server.finalized.has(next)).toBe(true);
    expect([refused, next].map(env.gps.isRideWaitingToBeSent)).toEqual([true, false]);
    expect(env.gps.hasRideWaitingToBeSent(1)).toBe(true); // Today still says that one waits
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
    // Known to wait also while the account is not confirmed: the summary is open then too.
    expect(env.gps.hasRideWaitingToBeSent(1)).toBe(true);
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

  // ---- mutations nothing noticed before (#477) ----
  test('only finishing fails: one request per attempt, not a series of quick ones', async () => {
    await aRides();
    server.finalizeFailure = { status: 500, data: {} };
    await stop();
    const stopped = server.finalizeAt.length;
    await pass(1_200_000);
    const at = server.finalizeAt.slice(stopped);
    const gaps = at.slice(1).map((t, i) => t - at[i]!);
    expect(at.length).toBeGreaterThan(3);
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(10_000);
    expect(at.length).toBeLessThan(10);
  });

  test('a request of the previous session decides nothing: the owner who is back sends the batch', async () => {
    const ride = await aRides();
    const g = gate();
    server.ingestGate = g.wait;
    server.ingestFailure = 'timeout';
    await press(async () => void env.gps.uploadBufferSnapshot()); // on its way, no answer
    expect(server.batches).toHaveLength(1);
    await logout();
    server.ingestFailure = null;
    await login('a@x.pl'); // A again, in a new session; the recovery meets the old request
    server.ingestGate = null;
    g.open();
    await pass(4_000); // sooner than any timer or repetition
    expect(deliveredSeqs(ride)).toEqual(upTo(5));
  });

  test('a batch the server refuses does not hold back the other batches of its ride', async () => {
    const ride = await aRides();
    server.ingestFailure = { status: 503, data: {} };
    await pass(31_000);
    const refusedBatch = server.batches[0]!.id;
    await record(3);
    await pass(31_000);
    server.ingestFailure = null;
    server.refusedBatch = refusedBatch;
    await stop();
    await pass(60_000);
    expect(deliveredSeqs(ride)).toEqual([6, 7, 8]);
    expect(server.finalized.has(ride)).toBe(false); // its first points are not there
  });

  test('the delivery after STOP ends although the next ride always has points waiting', async () => {
    const first = await aRides();
    server.finalizeFailure = { status: 503, data: {} };
    await stop();
    await press(async () => expect(await env.ride.handleStartRide('BIKE')).toBe(true));
    await back();
    await record(3);
    // The next ride's points are refused a place on the server, not the first ride's end.
    server.ingestFailure = { status: 503, data: {} };
    await pass(60_000);
    expect(server.finalized.has(first)).toBe(true);
    server.batches = [];
    await pass(300_000);
    // Only the timer of the ride being recorded: one batch per 30 s.
    expect(server.batches.length).toBeLessThanOrEqual(10);
  });

  test('ending the background work ends the delivery after STOP too', async () => {
    await aRides();
    server.ingestFailure = { status: 503, data: {} };
    await stop();
    await back();
    const asked = server.requests.length;
    env.gps.stopGpsBackgroundSync();
    await pass(1_200_000);
    await networkEvent(false);
    await networkEvent(true);
    await pass(60_000);
    expect(server.requests.length).toBe(asked);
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
    const before = tracking()!.startSlot!;
    const ends = queued();
    expect(ends).toMatchObject([{ activity_id: first, owner_user_id: 1 }]);
    await press(async () => expect(await env.ride.handleStartRide('BIKE')).toBe(true));
    const after = tracking()!.startSlot!;
    expect(after.start_time).toBe(before.start_time);
    expect(after.client_request_id).not.toBe(before.client_request_id);
    expect(after.activityId).not.toBe(first);
    expect(queued()).toEqual(ends);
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

describe('9. what the ride screen says during a ride (#477)', () => {
  const said = (what: 'alarm' | 'bar' | 'gps') => [...new Set(env.hud.map((h) => h[what]))];

  test('a normal ride with coverage: GPS OK and no banner, at any moment', async () => {
    const ride = await aStarts();
    expect(env.ride.gpsSignal).toBe(false); // no position yet
    await fix();
    await pass(2_000);
    env.hud.length = 0;
    await rideFor(300);
    expect(deliveredSeqs(ride).length).toBeGreaterThan(40);
    expect([said('gps'), said('bar'), said('alarm')]).toEqual([[true], [false], [false]]);
  });

  test.each<[string, () => void, () => Promise<void>]>([
    ['the server refuses', () => void (server.ingestFailure = { status: 503, data: {} }),
      async () => void (server.ingestFailure = null)],
    ['no coverage', () => offline(), () => coverage()],
  ])('points really wait (%s): only the status bar says it, GPS stays OK, and it goes by itself (#556)', async (_n, fail, back) => {
    const ride = await aStarts();
    await rideFor(60);
    fail();
    await rideFor(60);
    expect([env.ride.unsentPoints > 0, env.ride.gpsRecoveryVisible]).toEqual([false, false]); // the usual wait
    await rideFor(90);
    expect(env.ride.unsentPoints).toBeGreaterThan(10);
    expect(env.ride.gpsSignal).toBe(true);
    await back();
    await rideFor(90);
    expect(env.ride.unsentPoints).toBe(0);
    expect(said('alarm')).toEqual([false]);
    expect(env.ride.isRecording).toBe(true);
    expect(deliveredSeqs(ride).length).toBeGreaterThan(40);
  });

  test('the first position is 102 s old: no alarm at the start of a ride (#556)', async () => {
    const ride = await aStarts();
    await pass(3_000);
    await fix({}, Date.now() - 102_000); // the last one the phone remembers
    await pass(2_000);
    const firstReal = Math.floor(Date.now() / 1000);
    await fix(); // and the first real one
    await pass(2_000);
    expect(deliveredSeqs(ride)).toEqual([]); // the first sending is still to come
    await rideFor(150);
    expect([said('bar'), said('alarm')]).toEqual([[false], [false]]);
    const sent = deliveredSeqs(ride);
    expect(sent.map((seq) => seq - sent[0]! + 1)).toEqual(upTo(sent.length));
    // Named after the first real position: the old one is left out (#561).
    expect(Math.floor(sent[0]! / SEQ_BLOCK)).toBe(firstReal);
  });

  test('no network from the very start, the first position is old: the bar after 90 s of waiting, never an alarm', async () => {
    const ride = await aStarts();
    offline();
    await fix({}, Date.now() - 102_000);
    await rideFor(85);
    expect(said('bar')).toEqual([false]);
    await rideFor(15);
    await pass(2_000);
    expect(env.ride.unsentPoints).toBe(20); // without the old one (#561)
    expect(said('alarm')).toEqual([false]);
    await coverage();
    await rideFor(40);
    expect(env.ride.unsentPoints).toBe(0);
    expect(deliveredSeqs(ride).slice(0, 20).map((seq) => seq % SEQ_BLOCK)).toEqual(upTo(20));
  });

  test('the wait goes on through a kill of the app', async () => {
    // `kill` drops the fake timers, which also sets their clock back.
    const restartNow = async () => {
      const now = Date.now();
      kill();
      jest.setSystemTime(now);
      await launch();
    };
    await aStarts();
    offline();
    await rideFor(60);
    await restartNow();
    await rideFor(20);
    expect(env.ride.unsentPoints).toBe(0);
    await rideFor(20);
    await pass(2_000);
    expect(env.ride.unsentPoints).toBeGreaterThan(15);
    await restartNow();
    expect(env.ride.unsentPoints).toBeGreaterThan(15); // at once, not after another 90 s
    expect(env.ride.gpsRecoveryVisible).toBe(false);
  });

  test.each([
    ['ahead', 3_600_000],
    ['back', -3_600_000],
  ])('the phone clock jumps an hour %s: nobody waits longer, and a real wait is still told', async (_n, jump) => {
    await aStarts();
    offline();
    await rideFor(20);
    jest.setSystemTime(Date.now() + jump);
    await pass(1_000);
    await fix({}, Date.now() - jump); // GPS time goes on as before
    await pass(2_000);
    env.hud.length = 0;
    await rideFor(40, jump);
    expect(said('bar')).toEqual([false]);
    await rideFor(60, jump);
    expect([env.ride.unsentPoints > 0, env.ride.gpsRecoveryVisible]).toEqual([true, false]);
  });

  test('the ride ends without a network: the alarm comes only then, and goes once the points are sent', async () => {
    const ride = await aStarts();
    offline();
    await rideFor(120);
    expect(said('alarm')).toEqual([false]);
    let ended!: Promise<unknown>;
    await press(async () => void (ended = env.ride.handleStopRide()));
    await pass(90_000);
    await press(() => ended);
    expect(env.ride.gpsRecoveryVisible).toBe(true);
    await pass(600_000); // the app keeps trying, in vain
    expect(env.ride.gpsRecoveryVisible).toBe(true);
    await coverage();
    await pass(400_000);
    expect(env.ride.gpsRecoveryVisible).toBe(false);
    expect(deliveredSeqs(ride)).toEqual(upTo(24));
  });

  test.each<[string, (whole: string) => string, boolean]>([
    ['cut short, with a network', (whole) => whole.slice(0, -8), true],
    ['cut short, without a network', (whole) => whole.slice(0, -8), false],
    ['without its times, without a network', (whole) => JSON.stringify({ point: JSON.parse(whole).point }), false],
  ])('the note since when points wait is damaged (%s): the ride screen goes on and the note is made again', async (_n, damage, network) => {
    const ride = await aStarts();
    await rideFor(10);
    if (!network) offline();
    await rideFor(40);
    const note = 'gps_waiting_since';
    world().mem.set(note, damage(world().mem.get(note)!));
    const before = env.ride.liveDistanceKm;
    env.hud.length = 0;
    await rideFor(10);
    await pass(2_000);
    expect(env.ride).toMatchObject({ gpsSignal: true, liveSpeed: 4 });
    expect(env.ride.liveDistanceKm).toBeGreaterThan(before);
    expect(said('gps')).toEqual([true]);
    expect(JSON.parse(world().mem.get(note)!)).toEqual({
      point: expect.any(String), phone: expect.any(Number), gps: expect.any(Number),
    });
    await rideFor(100);
    expect([env.ride.unsentPoints > 0, env.ride.gpsRecoveryVisible]).toEqual([!network, false]);
    await coverage();
    await rideFor(40);
    expect(env.ride.unsentPoints).toBe(0);
    expect(deliveredSeqs(ride).slice(0, 30)).toEqual(upTo(30));
  });

  test('the backlog stays on the screen while the ride is paused', async () => {
    await aStarts();
    await rideFor(20);
    offline();
    await rideFor(20);
    await press(() => env.ride.pause());
    await pass(120_000);
    expect([env.ride.unsentPoints > 0, env.ride.gpsRecoveryVisible]).toEqual([true, false]);
    await coverage();
    await pass(60_000);
    expect([env.ride.unsentPoints > 0, env.ride.gpsRecoveryVisible]).toEqual([false, false]);
  });

  test('a restart in the middle of a ride brings no banner about points recorded a moment ago', async () => {
    await aStarts();
    await rideFor(20);
    await restart();
    await rideFor(60);
    expect(env.ride.isRecording).toBe(true);
    expect([said('bar'), said('alarm')]).toEqual([[false], [false]]);
  });

  test('points that were not even put in a batch count too (the account is not confirmed)', async () => {
    await aStarts();
    await pass(31_000);
    offline();
    await restart();
    await rideFor(60);
    expect([env.ride.unsentPoints > 0, env.ride.gpsRecoveryVisible]).toEqual([false, false]);
    await rideFor(60);
    expect(world().mem.get('gps_outbox') ?? '[]').toBe('[]');
    expect([env.ride.unsentPoints > 0, env.ride.gpsRecoveryVisible]).toEqual([true, false]);
  });

  test('after a pause the signal is looked for again', async () => {
    await aStarts();
    await rideFor(30);
    await press(() => env.ride.pause());
    await pass(4_000);
    await press(() => env.ride.resume());
    await pass(2_000);
    expect(env.ride.gpsSignal).toBe(false);
    await fix();
    await pass(2_000);
    expect(env.ride.gpsSignal).toBe(true);
  });

  // An ended ride is undelivered until the server has it. The flag then comes up together with
  // the end of the ride, on a ride screen that has no button any more: the false alarm of #501.
  test.each<[string, () => () => Promise<void>, ('ride' | 'ended')[], boolean]>([
    ['with a network', () => async () => undefined, [], false],
    [
      'with slow sending',
      () => {
        let release!: () => void;
        server.ingestGate = new Promise<void>((resolve) => (release = resolve));
        return async () => release();
      },
      ['ended'], // the summary is there before the answer (#658)
      false,
    ],
    [
      'whose end the server takes at the second attempt',
      () => {
        server.finalizeFailure = { status: 503, data: {}, headers: { 'retry-after': '40' } };
        return async () => void (server.finalizeFailure = null);
      },
      ['ended'],
      false,
    ],
    ['without a network', () => (offline(), async () => undefined), ['ended'], true],
  ])('ending a ride %s: unsent points are never reported for the open ride', async (_how, begin, flagged, waits) => {
    await aStarts();
    await rideFor(30);
    const release = begin();
    env.flagged.length = 0;
    let ended!: Promise<unknown>;
    await press(async () => void (ended = env.ride.handleStopRide()));
    await pass(12_000);
    await release();
    await pass(90_000);
    await press(() => ended);
    expect([...new Set(env.flagged)]).toEqual(flagged);
    expect(env.ride.isRecording).toBe(false);
    expect(env.ride.gpsRecoveryVisible).toBe(waits);
  });

  test('a stopped ride that still waits is shown during the next one', async () => {
    await aStarts();
    await rideFor(20);
    server.finalizeFailure = { status: 503, data: {}, headers: { 'retry-after': '600' } };
    await press(() => env.ride.handleStopRide());
    await press(async () => expect(await env.ride.handleStartRide('BIKE')).toBe(true));
    await rideFor(30);
    expect(env.ride.gpsRecoveryVisible).toBe(true);
    expect(env.ride.gpsSignal).toBe(true);
  });

  test('the signal is lost: the screen says so although the last position is still known', async () => {
    await aStarts();
    await rideFor(30);
    const last = { coords: { accuracy: 5 }, timestamp: Date.now() };
    world().lastKnown = () => last; // the phone keeps repeating the old one
    await pass(60_000);
    expect(env.ride.liveCoord).not.toBeNull();
    expect(env.ride.gpsSignal).toBe(false);
    expect(env.ride.gpsRecoveryVisible).toBe(false);
    await fix();
    await pass(2_000);
    expect(env.ride.gpsSignal).toBe(true);
  });

  test('the phone clock is turned back during a ride: no signal until a new position comes', async () => {
    await aStarts();
    await rideFor(30);
    expect(env.ride.gpsSignal).toBe(true);
    const back = 600_000;
    jest.setSystemTime(Date.now() - back);
    await pass(2_000);
    expect(env.ride.gpsSignal).toBe(false);
    await fix({}, Date.now() + back); // GPS time does not go back
    await pass(2_000);
    expect(env.ride.gpsSignal).toBe(true);
  });

  test.each([
    ['ahead', 300_000],
    ['behind', -300_000],
  ])('a phone clock 5 minutes %s: nothing on a normal ride, the status bar when points really wait', async (_n, clock) => {
    await aStarts();
    env.hud.length = 0;
    await rideFor(200, clock);
    expect([said('bar'), said('alarm')]).toEqual([[false], [false]]);
    offline();
    await rideFor(60, clock);
    expect([env.ride.unsentPoints > 0, env.ride.gpsRecoveryVisible]).toEqual([false, false]);
    await rideFor(90, clock);
    expect([env.ride.unsentPoints > 0, env.ride.gpsRecoveryVisible]).toEqual([true, false]);
  });

  test('standing at the lights: no new positions are reported, but GPS works and is OK', async () => {
    await aStarts();
    await rideFor(30);
    env.hud.length = 0;
    world().lastKnown = () => ({ coords: { accuracy: 8 }, timestamp: Date.now() - 1_000 });
    await pass(180_000);
    expect(said('gps')).toEqual([true]);
  });

  test('standing: the speed is the one the phone reports now, not the last one while moving (#493)', async () => {
    await aStarts();
    await rideFor(30);
    expect(env.ride.liveSpeed).toBeGreaterThan(0);
    world().lastKnown = () => ({ coords: { accuracy: 8, speed: 0 }, timestamp: Date.now() - 1_000 });
    await pass(14_000);
    expect([env.ride.liveSpeed, env.ride.gpsSignal]).toEqual([0, true]);
    await fix();
    await pass(2_000);
    expect(env.ride.liveSpeed).toBeGreaterThan(0);
  });

  test('after a restart the speed from before it is not shown (#493)', async () => {
    await aStarts();
    await rideFor(30);
    await restart();
    await pass(2_000);
    expect(env.ride.isRecording).toBe(true);
    expect([env.ride.liveSpeed, env.ride.gpsSignal]).toEqual([0, false]);
  });

  test('the phone moves but recording gets nothing: no "GPS OK" (#493)', async () => {
    await aStarts();
    await rideFor(30);
    await restart();
    const from = Date.now(); // 5 m/s
    world().lastKnown = () => ({
      coords: { accuracy: 8, speed: 5, latitude: 52.5 + ((Date.now() - from) / 1000) * 0.000045, longitude: 21 },
      timestamp: Date.now(),
    });
    await pass(120_000);
    expect(env.ride.gpsSignal).toBe(false);
    world().lastKnown = null;
    await fix();
    await pass(2_000);
    expect(env.ride.gpsSignal).toBe(true);
  });

  test.each<[string, () => void]>([
    ['positions too inaccurate to record', () => undefined],
    ['an inaccurate last known position', () => {
      world().lastKnown = () => ({ coords: { accuracy: 900 }, timestamp: Date.now() });
    }],
  ])('%s are not a signal', async (_n, setup) => {
    await aStarts();
    setup();
    for (let i = 0; i < 12; i += 1) {
      await pass(5_000);
      await fix({ accuracy: 300 });
    }
    expect(env.ride.gpsSignal).toBe(false);
  });

  test('an old position from before the ride is not a signal', async () => {
    const old = Date.now() - 600_000;
    world().lastKnown = () => ({ coords: { accuracy: 5 }, timestamp: old });
    await aStarts();
    await fix({}, old);
    await pass(10_000);
    expect(env.ride.gpsSignal).toBe(false);
  });

  describe('recording got no position, but the phone knows one, e.g. for navigation (#912)', () => {
    /** Another app orders positions: always fresh and exact. */
    const anotherApp = (metresPerSecond: number) => {
      const from = Date.now();
      world().lastKnown = () => ({
        coords: {
          accuracy: 5,
          speed: metresPerSecond,
          latitude: 52.123456 + (((Date.now() - from) / 1000) * metresPerSecond) / 111_320,
          longitude: 21,
        },
        timestamp: Date.now(),
      });
    };
    /** The screen is looked at all the time, not only at the end. */
    const watch = async (seconds: number) => {
      for (let s = 0; s < seconds; s += 5) await pass(5_000);
    };
    /** The screens are made anew or the server confirms the account: the same process, the task runs. */
    const orderedAgain = () => press(async () => expect(await env.svc.restoreRideSessionIfNeeded(1)).toBe('active'));

    test.each([['standing', 0], ['riding', 5]])('%s after START: never a signal, a recorded position brings it', async (_n, speed) => {
      anotherApp(speed);
      await aStarts();
      env.hud.length = 0;
      await watch(120);
      expect(said('gps')).toEqual([false]);
      expect(env.ride.liveCoord).toBeNull();
      await fix();
      await pass(2_000);
      expect(env.ride.gpsSignal).toBe(true);
    });

    test('the task ordered again in the same process does not make a dead recording healthy', async () => {
      await aStarts();
      anotherApp(5);
      await watch(60);
      env.hud.length = 0;
      await orderedAgain();
      await watch(20);
      expect(said('gps')).toEqual([false]);
    });

    test('nor one that got positions before and died: the phone has gone on without it', async () => {
      await aStarts();
      await rideFor(30);
      anotherApp(5);
      await watch(120);
      expect(env.ride.gpsSignal).toBe(false);
      env.hud.length = 0;
      await orderedAgain();
      await watch(20);
      expect(said('gps')).toEqual([false]);
    });

    test('the account confirmed by the server after a restart without coverage: still no signal', async () => {
      await aStarts();
      offline();
      await restart();
      anotherApp(5);
      await watch(60);
      env.hud.length = 0;
      const starts = world().locationStarts;
      await coverage();
      await watch(60);
      expect(world().locationStarts).toBeGreaterThan(starts);
      expect(said('gps')).toEqual([false]);
    });

    test('standing after the first point, the task ordered again: no false alarm', async () => {
      await aStarts();
      await rideFor(30);
      const last = { latitude: 52.5, longitude: 21 };
      await fix(last);
      world().lastKnown = () => ({ coords: { accuracy: 8, speed: 0, ...last }, timestamp: Date.now() });
      env.hud.length = 0;
      await watch(60);
      await orderedAgain();
      await watch(60);
      expect(said('gps')).toEqual([true]);
    });

    test('a pause and a next ride look for the signal of their own', async () => {
      await aStarts();
      await rideFor(30);
      anotherApp(0);
      await press(() => env.ride.pause());
      await press(() => env.ride.resume());
      await watch(60);
      expect(env.ride.gpsSignal).toBe(false);
      await fix();
      await pass(2_000);
      expect(env.ride.gpsSignal).toBe(true);
      await press(() => env.ride.handleStopRide());
      await press(async () => expect(await env.ride.handleStartRide('BIKE')).toBe(true));
      await watch(60);
      expect(env.ride.gpsSignal).toBe(false);
    });

    test('a position recording got but cannot record is not enough', async () => {
      anotherApp(0);
      await aStarts();
      await fix({ accuracy: 300 });
      env.hud.length = 0;
      await watch(60);
      expect(said('gps')).toEqual([false]);
    });
  });
});

describe('10. a ride that does not start (#477)', () => {
  const created = () => [...server.owners.keys()];
  const start = (type: 'BIKE' | 'RUN', started: boolean) =>
    press(async () => expect(await env.ride.handleStartRide(type)).toBe(started));

  test.each([
    ['background', 'locationAlways'],
    ['foreground', 'locationOff'],
  ] as const)('%s location refused: no ride is created and the rider reads what to choose and where', async (which, key) => {
    /* eslint-disable @typescript-eslint/no-require-imports */
    const { stringsPl } = require('../../src/i18n/strings.pl');
    const { stringsEn } = require('../../src/i18n/strings.en');
    const { useI18n } = require('../../src/i18n/useI18n');
    /* eslint-enable @typescript-eslint/no-require-imports */
    await login('a@x.pl');
    if (which === 'background') world().backgroundDenied = true;
    else world().locationDenied = true;
    await start('BIKE', false);
    await env.act(async () => useI18n.getState().setLocale('en'));
    await start('BIKE', false);
    await env.act(async () => useI18n.getState().setLocale('pl'));
    expect(env.messages).toEqual([stringsPl.rideMessages[key], stringsEn.rideMessages[key]]);
    expect(env.messages[0]).toMatch(/Ustawienia.*Uprawnienia.*Lokalizacja/);
    expect(env.messages[1]).toMatch(/Settings.*Permissions.*Location/);
    expect(requestsTo('/activities/sessions')).toEqual([]);
    expect([queued(), env.ride.gpsRecoveryVisible]).toEqual([[], false]);

    world().backgroundDenied = false;
    world().locationDenied = false;
    await start('BIKE', true);
    expect(created()).toEqual([501]);
  });

  describe('the location of the phone (#911)', () => {
    /* eslint-disable-next-line @typescript-eslint/no-require-imports */
    const words = () => (require('../../src/i18n/strings.pl') as typeof import('../../src/i18n/strings.pl')).stringsPl;
    const points = () => JSON.parse(world().mem.get('gps_buffer') ?? '[]') as unknown[];

    test('switched off at START: no ride is created, and START works once it is on', async () => {
      await login('a@x.pl');
      world().servicesOff = true;
      await start('BIKE', false);
      expect(env.messages).toEqual([words().rideMessages.locationServicesOff]);
      expect([requestsTo('/activities/sessions'), queued(), world().locationStarts]).toEqual([[], [], 0]);
      world().servicesOff = false;
      await start('BIKE', true);
      await record(3);
      expect(points()).toHaveLength(3);
    });

    test('switched off while the server creates the ride: nothing records, the empty ride is ended', async () => {
      await login('a@x.pl');
      const g = gate();
      server.createGate = g.wait;
      let starting: Promise<boolean>;
      await press(async () => void (starting = env.ride.handleStartRide('BIKE')));
      expect(requestsTo('/activities/sessions')).toHaveLength(1);
      world().servicesOff = true;
      g.open();
      await press(async () => expect(await starting!).toBe(false));
      expect(env.messages).toEqual([words().rideMessages.locationServicesOff]);
      expect(world().locationStarts).toBe(0);
      expect(tracking()?.isTracking ?? false).toBe(false);
      await pass(60_000);
      expect([...server.finalized.keys()]).toEqual([501]);
      expect([queued(), env.ride.gpsRecoveryVisible]).toEqual([[], false]);
    });

    test('the phone does not answer: the ride starts and resumes', async () => {
      await login('a@x.pl');
      world().servicesOff = 'fails';
      await start('BIKE', true);
      await press(async () => expect(await env.ride.pause()).toBe(true));
      await press(async () => expect(await env.ride.resume()).toBe(true));
      await record(2);
      expect(points()).toHaveLength(2);
    });

    test('no GPS position does not stop a start', async () => {
      await login('a@x.pl');
      world().lastKnown = null;
      await start('BIKE', true);
      expect(env.edges).toEqual([]);
    });

    test('only an approximate place: the ride starts and resumes, and the rider reads why it is not recorded', async () => {
      await login('a@x.pl');
      world().approximate = true;
      await start('BIKE', true);
      const told = { title: words().gpsAlpine.preciseTitle, message: words().gpsAlpine.preciseBody, variant: 'warning' };
      expect(env.edges).toEqual([told]);
      await press(async () => expect(await env.ride.pause()).toBe(true));
      await press(async () => expect(await env.ride.resume()).toBe(true));
      expect(env.edges).toEqual([told, told]);
    });

    test('switched off at a resume: the ride stays paused with all it has, then resumes', async () => {
      await aRides('paused');
      const [before, starts] = [world().mem.get('tracking_state'), world().locationStarts];
      world().servicesOff = true;
      await press(async () => expect(await env.ride.resume()).toBe(false));
      expect(env.edges.at(-1)).toMatchObject({
        title: words().rideMessages.resumeLocationOff,
        message: words().rideMessages.resumeLocationOffBody,
      });
      expect([env.ride.isRecording, env.ride.ridePaused, world().locationStarts]).toEqual([true, true, starts]);
      expect(world().mem.get('tracking_state')).toBe(before);
      expect(points()).toHaveLength(5);
      world().servicesOff = false;
      await press(async () => expect(await env.ride.resume()).toBe(true));
      await record(4);
      expect(points()).toHaveLength(9);
    });

    test('STOP works after a refused resume, and the whole ride is sent', async () => {
      const ride = await aRides('paused');
      world().servicesOff = true;
      await press(async () => expect(await env.ride.resume()).toBe(false));
      await press(() => env.ride.handleStopRide());
      await pass(60_000);
      expect(tracking()).toMatchObject({ isTracking: false });
      expect(server.points.get(ride)).toHaveLength(5);
      expect([...server.finalized.keys()]).toEqual([ride]);
      expect(queued()).toEqual([]);
    });

    test('the permission taken away during a pause: the resume says so and the ride stays paused', async () => {
      await aRides('paused');
      world().backgroundDenied = true;
      await press(async () => expect(await env.ride.resume()).toBe(false));
      expect(env.edges.at(-1)).toMatchObject({ title: words().gpsAlpine.permissionTitle });
      expect(env.ride.ridePaused).toBe(true);
    });

    test('STOP while the phone still asks at a resume: the ended ride does not come back', async () => {
      await aRides('paused');
      const g = gate();
      world().permissionGate = g.wait;
      const starts = world().locationStarts;
      let resumed: Promise<boolean>;
      await press(async () => void (resumed = env.ride.resume()));
      await press(() => env.ride.handleStopRide());
      g.open();
      await press(async () => expect(await resumed!).toBe(false));
      expect(tracking()).toMatchObject({ isTracking: false });
      expect(world().locationStarts).toBe(starts);
    });
  });

  /** A ride that started on the phone, ended, and whose network came back is one ride of the server. */
  const numbered = async (recover: () => Promise<unknown>) => {
    await press(() => env.ride.handleStopRide());
    await coverage();
    await recover();
    await pass(120_000);
  };

  test.each<[string, () => Promise<unknown>]>([
    ['reopening the app', () => restart()],
    ['the button', () => press(() => env.ride.handleGpsRecoveryPress())],
  ])('START without coverage (#796) is one ride of the server after coverage is back (%s)', async (_n, recover) => {
    await login('a@x.pl');
    offline();
    await start('BIKE', true);
    expect(tracking()!.activityId).toBeLessThan(0);
    await record(5);
    await numbered(recover);
    expect(created()).toEqual([501]);
    expect(tracking()).toMatchObject({ isTracking: false });
  });

  test('another kind of ride can be started right after one that started on the phone', async () => {
    await login('a@x.pl');
    offline();
    await start('BIKE', true);
    await record(3);
    await press(() => env.ride.handleStopRide());
    await coverage();
    // Two starts in the same millisecond are one start to the server; the rider cannot press that fast.
    await pass(1_000);
    await start('RUN', true);
    await record(3);
    await press(() => env.ride.handleStopRide());
    await press(() => env.ride.handleGpsRecoveryPress());
    await pass(120_000);
    expect(created()).toEqual([501, 502]);
  });

  test('the server created the ride but the answer was lost: the ride on the phone is that very ride', async () => {
    await login('a@x.pl');
    server.createReplyLost = true;
    await start('BIKE', true);
    await record(3);
    server.createReplyLost = false;
    await pass(5_000);
    await numbered(() => restart());
    expect(created()).toEqual([501]);
  });

  test('recovery running during a START does not take away its identity', async () => {
    await login('a@x.pl');
    server.createReplyLost = true;
    const g = gate();
    server.createGate = g.wait;
    let starting!: Promise<boolean>;
    await press(async () => void (starting = env.ride.handleStartRide('BIKE')));
    await settle();
    await press(() => env.gps.recoverGpsDataOnLaunch());
    g.open();
    await press(async () => expect(await starting).toBe(true));
    await record(3);
    Object.assign(server, { createReplyLost: false, createGate: null });
    await pass(5_000);
    await numbered(() => restart());
    expect(created()).toEqual([501]);
  });
});

describe('11. the vibration tells the result, not the touch (#540)', () => {
  const felt = (): string[] => {
    /* eslint-disable-next-line @typescript-eslint/no-require-imports */
    const { HapticService } = require('../../src/services/HapticService') as typeof import('../../src/services/HapticService');
    const out: string[] = [];
    jest.spyOn(HapticService, 'trigger').mockImplementation((pattern) => void out.push(pattern));
    return out;
  };

  test('start, pause and resume: one each, only once the recording has answered', async () => {
    await login('a@x.pl');
    const out = felt();
    let open!: () => void;
    world().permissionGate = new Promise<void>((r) => (open = r));
    let starting!: Promise<boolean>;
    await press(async () => void (starting = env.ride.handleStartRide('BIKE')));
    expect([env.ride.isRecording, out]).toEqual([false, []]);
    world().permissionGate = null;
    await press(async () => {
      open();
      expect(await starting).toBe(true);
    });
    expect(out).toEqual(['ride_start']);
    await press(() => env.ride.pause());
    await press(() => env.ride.pause()); // already paused: nothing happened
    await press(() => env.ride.resume());
    expect(out).toEqual(['ride_start', 'ride_pause', 'ride_resume']);
  });

  test('a refused location never feels like a start', async () => {
    await login('a@x.pl');
    const out = felt();
    world().locationDenied = true;
    await press(async () => expect(await env.ride.handleStartRide('BIKE')).toBe(false));
    expect(out).toEqual(['ride_warning']);
  });

  test('a failed resume warns and the ride stays paused', async () => {
    await aRides('paused');
    const out = felt();
    world().locationStartFails = true;
    await press(async () => expect(await env.ride.resume()).toBe(false));
    expect([env.ride.ridePaused, out]).toEqual([true, ['ride_warning']]);
  });

  test('a broken vibration does not break the start', async () => {
    await login('a@x.pl');
    felt();
    /* eslint-disable-next-line @typescript-eslint/no-require-imports */
    const { HapticService } = require('../../src/services/HapticService');
    HapticService.trigger.mockImplementation(() => {
      throw new Error('no motor');
    });
    await press(async () => expect(await env.ride.handleStartRide('BIKE')).toBe(true));
    expect(env.ride.isRecording).toBe(true);
  });
});

describe('"Wyślij niewysłane jazdy" says what really happened', () => {
  const SENT = 'Punkty GPS wysłane';
  const NOTHING = 'Nic nie czeka na wysłanie';
  /** The attempts have pauses between them, so time passes until the answer. */
  const finish = async (action: () => Promise<unknown>) => {
    let done = false;
    await env.act(async () => void action().finally(() => (done = true)));
    for (let i = 0; i < 60 && !done; i += 1) await pass(1_000);
    expect(done).toBe(true);
  };
  const send = async () => {
    env.edges.length = 0;
    await finish(() => env.ride.handleGpsRecoveryPress());
    expect(env.ride.gpsRecoveryBusy).toBe(false);
    expect(env.edges).toHaveLength(1);
    return env.edges[0]!;
  };
  const expectSafeOnPhone = (edge: Env['edges'][number]) => {
    expect(edge.title).toBe('Część danych GPS nadal czeka');
    expect(edge.message).toBe('Dane jazdy są bezpieczne w telefonie. Aplikacja będzie ponawiać wysyłanie.');
    expect(edge.variant).toBe('warning');
  };

  test('a ride in progress, no network for 40 s: the points wait on the phone', async () => {
    const ride = await aStarts();
    await rideFor(20);
    offline();
    await networkEvent(false);
    await rideFor(40);
    const before = deliveredSeqs(ride).length;
    expect(env.gps.getGpsSyncStatus().pendingPoints).toBeGreaterThan(0);
    expect(env.ride.gpsRecoveryVisible).toBe(false); // too fresh for the banner
    expectSafeOnPhone(await send());
    expect(deliveredSeqs(ride)).toHaveLength(before);

    server.down = null; // coverage is back, the app has not noticed yet
    expect(await send()).toMatchObject({ title: SENT, variant: 'success' });
    expect(env.gps.getGpsSyncStatus().pendingPoints).toBe(0);
    expect(deliveredSeqs(ride)).toEqual(upTo(12));
  });

  test('a restart without coverage during a ride: nothing can be sent yet', async () => {
    const ride = await aStarts();
    offline();
    await networkEvent(false);
    await rideFor(20);
    await restart();
    expect(env.ride.isRecording).toBe(true);
    expectSafeOnPhone(await send());
    expect(deliveredSeqs(ride)).toEqual([]);
  });

  test.each([['without coverage', offline], ['with coverage', () => undefined]])(
    'nothing waits (%s): no word about sending',
    async (_n, network) => {
      await login('a@x.pl');
      network();
      expect(await send()).toMatchObject({ title: NOTHING, message: NOTHING, variant: 'success' });
    },
  );

  test('all points sent, but the end of the ride not: still waiting', async () => {
    const ride = await aRides();
    server.finalizeFailure = { status: 503, data: {} };
    await finish(() => env.ride.handleStopRide());
    expect(env.gps.getGpsSyncStatus().pendingPoints).toBe(0);
    expectSafeOnPhone(await send());
    expect(server.finalized.has(ride)).toBe(false);
  });
});

describe('the phone storage fails for a moment', () => {
  /** One write of this key fails. */
  const failWrite = (key: string) => void (world().crashKey = key);
  const failReads = (key: string) =>
    void (world().onRead = (k) => {
      if (k === key) throw new Error('unreadable');
    });
  const stop = () => press(() => env.ride.handleStopRide());
  const gps = () => world().events.filter((e) => e.startsWith('gps:')).pop();

  test('STOP recorded, the state of the ride not: the ride is over and nobody says that it goes on', async () => {
    await aRides();
    failWrite('tracking_state');
    await stop();
    expect(tracking()).toMatchObject({ isTracking: true }); // the write that failed
    expect(env.gps.getOpenRideState()).toBeNull();
    expect(env.ride).toMatchObject({ isRecording: false, rideStopping: false });
    expect(env.ride.rideFinishState?.kind).toBe('recovery-required');
    expect(env.edge).toMatchObject({
      title: 'Trasa zapisana lokalnie',
      message: 'Jazda jest zapisana w telefonie. Aplikacja będzie ponawiać wysyłanie.',
    });
    expect(gps()).toBe('gps:off');
    await pass(3_000);
    expect(env.ride.liveDistanceKm).toBe(0); // the statistics of the ended ride do not come back
  });

  test.each([
    ['before the state of the ride was saved', 'tracking_state'],
    ['while the points were being sent', 'gps_outbox'],
  ])('STOP recorded, then a failure %s: sent and finished without a button or a restart', async (_name, key) => {
    const ride = await aRides();
    failWrite(key);
    await stop();
    expect(world().crashKey).toBeNull(); // it did fail
    expect(env.ride.rideFinishState?.kind).toBe('recovery-required');
    expect(server.finalized.has(ride)).toBe(false);
    await pass(10_000);
    expect(deliveredSeqs(ride)).toEqual(upTo(5));
    expect(server.finalized.has(ride)).toBe(true);
    expect(tracking()).toMatchObject({ isTracking: false });
  });

  test('STOP not recorded: the ride goes on and is recorded', async () => {
    const ride = await aRides();
    failWrite('pending_finalizations');
    await stop();
    expect(env.ride).toMatchObject({ isRecording: true, rideStopping: false });
    expect(env.edge?.message).toBe('Jazda nadal trwa. Przytrzymaj „Zakończ” jeszcze raz.');
    expect(env.ride.rideFinishState).toBeNull();
    expect(gps()).toBe('gps:on');
    await record(3);
    await pass(40_000);
    expect(deliveredSeqs(ride)).toEqual(upTo(8));
  });

  test('the store cannot be read: the buttons work again and the message is there', async () => {
    const ride = await aRides();
    failReads('tracking_state');
    await env.act(async () => {
      await expect(env.ride.handleStopRide()).resolves.toEqual({ navigated: false });
    });
    expect(env.gps.getOpenRideState()).toBe('unknown');
    expect(env.ride).toMatchObject({ isRecording: true, rideStopping: false });
    expect(env.edge?.title).toBe('Nie udało się zakończyć jazdy');
    world().onRead = null;
    await stop();
    await pass(5_000);
    expect(env.ride.isRecording).toBe(false);
    expect(server.finalized.has(ride)).toBe(true);
  });

  test.each(['tracking_state', 'current_stats', 'gps_outbox'])(
    'the statistics cannot read %s for a while: no "GPS OK", and the ride and its statistics go on',
    async (key) => {
      const ride = await aStarts();
      await rideFor(20);
      const before = env.ride.liveDistanceKm;
      expect(env.ride).toMatchObject({ gpsSignal: true, gpsRecoveryVisible: false });
      env.edges.length = 0;
      failReads(key);
      await env.act(async () => void (await jest.advanceTimersByTimeAsync(4_000)));
      expect(env.ride).toMatchObject({ isRecording: true, gpsSignal: false, liveSpeed: 0, liveDistanceKm: before });
      expect(env.edges).toEqual([]);
      world().onRead = null;
      await rideFor(20);
      expect(env.ride).toMatchObject({ isRecording: true, gpsSignal: true });
      expect(env.ride.liveDistanceKm).toBeGreaterThan(before);
      await stop();
      await pass(5_000);
      expect(deliveredSeqs(ride)).toEqual(upTo(8));
    },
  );

  test('the status bar keeps the waiting points when the store cannot be read', async () => {
    await aStarts();
    offline();
    await networkEvent(false);
    await rideFor(120);
    expect([env.ride.unsentPoints > 0, env.ride.gpsRecoveryVisible]).toEqual([true, false]);
    failReads('gps_outbox');
    await env.act(async () => void (await jest.advanceTimersByTimeAsync(4_000)));
    expect([env.ride.unsentPoints > 0, env.ride.gpsRecoveryVisible]).toEqual([true, false]);
    world().onRead = null;
  });

  test('a pause that failed is said, and no longer once it worked', async () => {
    await aRides();
    failWrite('tracking_state');
    await press(() => env.ride.pause());
    expect(env.ride.ridePaused).toBe(false);
    expect(env.edge?.title).toBe('Nie udało się wstrzymać jazdy');
    await press(() => env.ride.pause());
    expect(env.ride.ridePaused).toBe(true);
    expect(env.edge).toBeNull();

    failWrite('tracking_state');
    await press(() => env.ride.resume());
    expect(env.ride.ridePaused).toBe(true);
    expect(env.edge?.title).toBe('Nie udało się wznowić jazdy');
    await press(() => env.ride.resume());
    expect(env.ride.ridePaused).toBe(false);
    expect(env.edge).toBeNull();
  });

  test.each([
    ['its statistics not', () => failWrite('current_stats')],
    ['the waiting points cannot be read', () => failReads('gps_outbox')],
  ])('a pause recorded, %s: paused, GPS off, no word about a failure', async (_name, fail) => {
    await aRides();
    fail();
    await press(() => env.ride.pause());
    world().onRead = null;
    expect(tracking()).toMatchObject({ isPaused: true });
    expect(env.ride.ridePaused).toBe(true);
    expect(gps()).toBe('gps:off');
    expect(env.edge).toBeNull();
  });
});

describe('12. a ride without movement has a summary too (#569)', () => {
  /** STOP with time passing, as it may keep trying to send for a while. */
  async function stop() {
    let done = false;
    await env.act(async () => {
      const stopping = env.ride.handleStopRide().then(() => void (done = true));
      for (let i = 0; i < 400 && !done; i += 1) {
        await jest.advanceTimersByTimeAsync(1000);
        await tick(3);
      }
      await stopping;
    });
    await settle();
  }
  const standFor = async (seconds: number) => {
    for (let s = 0; s < seconds; s += 5) {
      await pass(5_000);
      await fix({ latitude: 52.123456, speed: 0 });
    }
  };
  const noMovement = { distanceKm: 0, unrecordedKm: 0 };

  test('standing still with a network: the summary with the time, sent like any ride', async () => {
    const ride = await aStarts();
    await standFor(60);
    await stop();
    expect(env.ride.isRecording).toBe(false);
    expect(env.ride.rideFinishState).toMatchObject({ kind: 'durable-success', summary: noMovement });
    expect(env.ride.rideFinishState!.summary!.elapsedS).toBeGreaterThanOrEqual(55);
    expect(server.finalized.get(ride)).toMatchObject({ distance: 0 });
    // The summary has the climb the server got.
    expect(env.ride.rideFinishState!.summary!.elevationGainM).toBe(server.finalized.get(ride)!.elevation_gain_m);
    expect(queued()).toEqual([]);
  });

  test('standing still without a network: the summary says it waits, then it is sent by itself', async () => {
    const ride = await aStarts();
    await standFor(60);
    offline();
    await stop();
    expect(env.ride.rideFinishState).toMatchObject({ kind: 'pending-finalization', summary: noMovement });
    expect(queued()).toEqual([expect.objectContaining({ activity_id: ride, distance_m: 0 })]);
    await coverage();
    await pass(300_000);
    expect(server.finalized.has(ride)).toBe(true);
    expect(queued()).toEqual([]);
  });

  test.each(['with', 'without'] as const)('no GPS for the whole ride, %s a network', async (network) => {
    await aStarts();
    await pass(60_000);
    if (network === 'without') offline();
    await stop();
    expect(env.ride.rideFinishState).toMatchObject({
      kind: network === 'with' ? 'durable-success' : 'pending-finalization',
      summary: noMovement,
    });
    expect(env.ride.rideFinishState!.summary!.elevationGainM).toBeUndefined();
    expect(env.ride.rideFinishState!.summary!.elapsedS).toBeGreaterThanOrEqual(55);
  });

  test('the app was killed in between: the time counts from the start of the ride', async () => {
    await aStarts();
    await standFor(30);
    const now = Date.now(); // the fake clock goes back with the timers
    kill();
    jest.setSystemTime(now);
    await launch();
    await pass(30_000);
    expect(env.ride.isRecording).toBe(true);
    await stop();
    expect(env.ride.rideFinishState).toMatchObject({ kind: 'durable-success', summary: noMovement });
    expect(env.ride.rideFinishState!.summary!.elapsedS).toBeGreaterThanOrEqual(55);
  });

  test('STOP without any ride makes no summary', async () => {
    await login('a@x.pl');
    await stop();
    expect(env.ride.rideFinishState).toBeNull();
  });
});

describe('13. WorkManager sends next to the screens (#758)', () => {
  /** The process dies; Android starts it again only for the task, without screens. */
  async function taskStartsTheApp(): Promise<void> {
    kill();
    jest.resetModules();
    phone().netListeners.clear();
    /* eslint-disable @typescript-eslint/no-require-imports */
    require('axios').defaults.adapter = adapter;
    env.gps = require('../../src/services/GpsSyncManager');
    require('../../src/services/rideDeliveryTask');
    /* eslint-enable @typescript-eslint/no-require-imports */
    env.unmount = () => undefined;
  }
  /** index.ts loads the task in every process of the app. */
  const loadTask = () => {
    /* eslint-disable-next-line @typescript-eslint/no-require-imports */
    require('../../src/services/rideDeliveryTask');
  };
  /** One run of the task; it is not awaited, as an app started for it is kept open. */
  const runTask = (runId: string) =>
    env.act(async () => {
      void world().deliveryTask!({ data: { runId } });
      await tick();
    });
  /* eslint-disable-next-line @typescript-eslint/no-require-imports */
  const owner = () => (require('../../src/services/gpsOwner') as typeof import('../../src/services/gpsOwner')).getActiveGpsOwner();

  test('the screens open while the task reads the stored session: the screens keep it', async () => {
    await login('a@x.pl');
    await taskStartsTheApp();
    const read = gate();
    phone().readGate = { key: ACCESS, wait: read.wait };
    await runTask('r1');
    await launch({ reset: false });
    read.open();
    phone().readGate = null;
    await settle();
    await settle();
    expect([signedIn(), shownUser(), owner()]).toEqual([true, 1, 1]);
    // The task did not take the session; it tries again later.
    expect(phone().runs).toEqual(['r1:false']);
  });

  test('the screens open while the task asks the server: the screens keep the session', async () => {
    await login('a@x.pl');
    await taskStartsTheApp();
    const answer = gate();
    server.profileGate = answer.wait;
    await runTask('r1');
    await launch({ reset: false });
    const changes: string[] = [];
    /* eslint-disable-next-line @typescript-eslint/no-require-imports */
    (require('../../src/services/gpsOwner') as typeof import('../../src/services/gpsOwner'))
      .subscribeActiveGpsOwner((next, _previous, change) => void changes.push(`${change}:${next}`));
    server.profileGate = null;
    answer.open();
    await pass(10_000);
    expect([signedIn(), shownUser(), owner()]).toEqual([true, 1, 1]);
    // The task gave way: it did not lock the session the screens had just confirmed.
    expect(changes).toEqual(['signed-in:1']);
    expect(phone().runs).toEqual(['r1:false']);
  });

  test('opened without coverage after STOP, then in the background: the ride goes when coverage is back', async () => {
    const ride = await aRides();
    offline();
    await restart();
    await press(() => env.ride.handleStopRide());
    await restart();
    loadTask();
    // The screens show the remembered account without the server (#673), but nothing is sent
    // until the server confirms it; they wait for coverage on a timer that does not run.
    expect(owner()).toBe(1);
    expect(server.finalized.has(ride)).toBe(false);
    server.down = null;
    phone().connected = true;
    await runTask('r1');
    await settle();
    expect(server.finalized.has(ride)).toBe(true);
    expect(phone().runs).toEqual(['r1:true']);
    expect([signedIn(), shownUser(), owner()]).toEqual([true, 1, 1]);
  });

  test('the server is reachable but answers 503 to the profile: the remembered account sends nothing', async () => {
    const ride = await aRides();
    offline();
    await restart();
    await press(() => env.ride.handleStopRide());
    server.down = { status: 503, data: {} };
    phone().connected = true;
    await restart();
    loadTask();
    expect(owner()).toBe(1);
    server.requests = [];
    await runTask('r1');
    await settle();
    // Only reads, never a write: no points, no finish, no token, no report.
    expect(server.requests.length).toBeGreaterThan(0);
    expect(server.requests.every((r) => r.method === 'get')).toBe(true);
    expect(server.finalized.has(ride)).toBe(false);
    expect(phone().runs).toEqual(['r1:false']);
    expect(owner()).toBe(1);
  });

  test('not confirmed and still no server: the task does not end, it tries again', async () => {
    await aRides();
    offline();
    await restart();
    await press(() => env.ride.handleStopRide());
    await restart();
    loadTask();
    await runTask('r1');
    expect(phone().runs).toEqual(['r1:false']);
  });

  test('the server refuses the session while the task sends: it stops for good', async () => {
    const ride = await aRides();
    offline();
    await restart();
    await press(() => env.ride.handleStopRide());
    await taskStartsTheApp();
    server.down = null;
    phone().connected = true;
    server.tokenFailure = REFUSED;
    server.refreshFailure = REFUSED;
    await runTask('r1');
    await settle();
    expect(phone().keystore.has(ACCESS)).toBe(false);
    expect(owner()).toBeNull();
    expect(phone().runs).toEqual(['r1:true']);
    expect(server.finalized.has(ride)).toBe(false);
    const before = server.requests.length;
    await runTask('r2');
    expect(server.requests.length).toBe(before);
    expect(phone().runs).toEqual(['r1:true', 'r2:true']);
  });
});

describe('14. the ride history kept for use without coverage', () => {
  /** A is signed in, has a history on the phone and a stopped ride that waits; no coverage. */
  async function aWithHistory(): Promise<number> {
    const ride = await aRides();
    env.cache.setHistory([{ id: 40, type: 'BIKE' }] as never, env.cache.currentOwner());
    offline();
    await env.act(async () => void env.ride.handleStopRide());
    await pass(2_000);
    return ride;
  }
  const waiting = () => queued().map((e) => [e.activity_id, e.owner_user_id]);

  test('there after the app is killed and opened without coverage, and after the server confirms the account', async () => {
    await aWithHistory();
    await restart();
    expect(await keptIds()).toEqual([40]);
    await coverage();
    await pass(10_000);
    expect([env.auth.auth.user.get()?.username, await keptIds()]).toEqual(['u1', [40]]);
  });

  test('OFF-J2: a passing failure with the account not known hides it, and it is back with the account', async () => {
    await aWithHistory();
    phone().keystore.delete(ACCOUNT);
    await restart();
    expect([signedIn(), await keptIds(), keptEntries()]).toEqual([false, null, ['history_1']]);
    await coverage();
    await pass(6_000);
    expect([shownUser(), await keptIds()]).toEqual([1, [40]]);
  });

  test('then the server refuses the account behind the login screen: the history goes', async () => {
    await aWithHistory();
    phone().keystore.delete(ACCOUNT);
    await restart();
    server.profileFailure = { status: 403, data: {} };
    await coverage();
    await pass(6_000);
    expect([signedIn(), keptEntries()]).toEqual([false, []]);
  });

  test('OFF-J9: a session revoked meanwhile ends when coverage is back; the unsent ride stays for its owner', async () => {
    const ride = await aWithHistory();
    await restart();
    server.validAccess.clear();
    server.refreshFailure = REFUSED;
    await coverage();
    await pass(6_000);
    expect([signedIn(), keptEntries()]).toEqual([false, []]);
    expect(waiting()).toEqual([[ride, 1]]);

    server.refreshFailure = null;
    await login('a@x.pl');
    await pass(10_000);
    expect([server.finalized.has(ride), waiting()]).toEqual([true, []]);
  });

  test.each<[string, Reply, number[] | null, string[]]>([
    ['403', { status: 403, data: {} }, null, []],
    ['401 also with a renewed token', { status: 401, data: {} }, null, []],
    ['503', { status: 503, data: {} }, [40], ['history_1']],
  ])('coverage is back, but the history is answered %s: the copy only after no decision, the unsent ride always stays', async (_n, reply, shown, left) => {
    const ride = await aWithHistory();
    await restart();
    server.ingestFailure = { status: 503, data: {} };
    server.historyFailure = reply;
    await coverage();
    await pass(6_000);
    const session = env.cache.currentOwner();
    const cause = await env.api.getHistory().then(() => null, (error: unknown) => error);
    const kept = await env.cache.historyAfter(cause, session);
    expect([kept?.items.map((item) => item.id) ?? null, keptEntries()]).toEqual([shown, left]);
    expect([signedIn(), shownUser(), waiting()]).toEqual([true, 1, [[ride, 1]]]);
  });

  test('killed in the middle of a sign-out: no stored session at the next launch, so the history goes', async () => {
    const ride = await aWithHistory();
    [ACCOUNT, ACCESS, REFRESH].forEach((key) => phone().keystore.delete(key));
    expect(keptEntries()).toEqual(['history_1']);
    await restart();
    expect([signedIn(), keptEntries(), waiting()]).toEqual([false, [], [[ride, 1]]]);
  });

  test('unsolicited B link keeps A history; logout and initiated B sign-in isolate it, preserving the unsent A ride', async () => {
    const ride = await aWithHistory();
    await restart();
    await coverage();
    server.ingestFailure = { status: 503, data: {} };
    await openLink();
    await settle();
    expect([shownUser(), await keptIds(), keptEntries()]).toEqual([1, [40], ['history_1']]);
    expect(waiting()).toEqual([[ride, 1]]);
    expect(server.requests.filter((r) => r.user === 2)).toEqual([]);

    await logout();
    expect([signedIn(), await keptIds(), keptEntries()]).toEqual([false, null, []]);
    expect(waiting()).toEqual([[ride, 1]]);
    await env.act(async () => env.auth.openSocialLogin('google'));
    await openLink();
    await settle();
    expect([shownUser(), await keptIds(), keptEntries()]).toEqual([2, null, []]);
    expect(waiting()).toEqual([[ride, 1]]);
    expect(requestsTo(`sessions/${ride}`).filter((r) => r.user === 2)).toEqual([]);
  });
});
