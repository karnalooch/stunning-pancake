/* eslint-env jest */
/**
 * Fake device + server for GPS durability tests.
 *
 * Real GpsSyncManager / gpsSyncStorage / gpsSyncUpload / gpsFinalization logic
 * runs against an in-memory MMKV-like store. Only native edges (Location,
 * TaskManager, NetInfo, axios, api client, auth) are faked. All state lives on
 * globalThis so it survives jest.resetModules(), which the tests use to emulate
 * a process restart (memory is lost, the store is not).
 */

export type Batch = {
  activityId: number | null;
  pointActivityIds: (number | null)[];
  seqs: number[];
  /** GPS times of the same points. */
  times?: number[];
  /** Latitudes of the same points. */
  lats?: number[];
  clientBatchId: string;
};

export type Answer = 'number' | 'route' | 'points' | 'end';

export type World = {
  mem: Map<string, string>;
  /** Number of storage writes/deletes so far; the process is "killed" at crashAtOp. */
  ops: number;
  crashAtOp: number | null;
  /** Kill on the (skip+1)-th write/delete of one specific key. */
  crashKey: string | null;
  crashKeySkip: number;
  /** Called before every read of the store; may throw. */
  onRead: ((key: string) => void) | null;
  /** Called before every write or delete of the store. */
  onWrite: ((key: string) => void) | null;
  /** The server has stored the request; its answer waits for this. Never settled: the answer is lost. */
  onAnswer: ((what: Answer) => Promise<void> | void) | null;
  online: boolean;
  sessionCreateFails: boolean;
  nextSessionId: number;
  /** Ingest requests that throw before one succeeds. */
  ingestFailures: number;
  /** Ingest requests the server stores although the phone gets no answer. */
  lostAnswers: number;
  finalizeFailures: number;
  patchFailures: number;
  onIngestRequest: (() => void) | null;
  onFinalizeRequest: (() => void) | null;
  onPatchRequest: (() => void) | null;
  /** activity id -> owning account, as the server sees it. */
  serverOwners: Map<number, number>;
  batches: Batch[];
  finalized: Map<number, { distance: number; endTime?: string; rideSeconds?: number; climbM?: number }>;
  finalizeCalls: number[];
  /** The end time in each of those calls. */
  finalizeEnds: (string | undefined)[];
  patches: { activityId: number; coords: [number, number][] }[];
  gets: number[];
  events: string[];
  taskHandler: ((arg: { data?: unknown; error?: unknown }) => Promise<void>) | null;
  /** The task WorkManager runs to send waiting rides (rideDeliveryTask.ts). */
  deliveryTask: ((arg: { data?: unknown; error?: unknown }) => Promise<void>) | null;
  locationStarts: number;
  /** What the phone shows during the ride: title and text. */
  notification: string[];
  locationStops: number;
  /** Android keeps the registration of the task when the process dies. */
  taskRegistered: boolean;
  /** Starting location updates is refused (the app is not on the screen). */
  locationStartFails: boolean;
  /** While set, every telemetry/finalize request waits for it (a slow network). */
  gate: Promise<void> | null;
  /** The same for sending the route. */
  patchGate: Promise<void> | null;
  /** The location permission prompt is answered "denied". */
  locationDenied: boolean;
  /** "Only while using the app": the background permission is refused. */
  backgroundDenied: boolean;
  /** The location of the whole phone is switched off; 'fails': the phone does not answer. */
  servicesOff: boolean | 'fails';
  /** Only an approximate place is allowed. */
  approximate: boolean;
  /** What the phone answers when asked for its last known position. */
  lastKnown: (() => unknown) | null;
  /** Session-create requests that reached the server. */
  sessionCreates: number;
  /** Awaited by the n-th session-create request before it is answered; may throw. */
  onSessionCreate: ((n: number) => Promise<void> | void) | null;
  sessionCreateAttempts: number;
  /** What the server answers a session create instead of a ride of its own (a burst start). */
  sessionAnswer: ((body: { start_time?: string }) => { id: number; start_time?: string }) | null;
  /** Like the backend: one activity id per request identity (`client_request_id`, or without it start_time). */
  idPerStartTime: Map<string, number> | null;
  /** Every session create that was asked for, also one that failed. */
  sessionBodies: { type?: string; start_time?: string; client_request_id?: string; event_id?: number }[];
  /** Slow native edges. Each call waits for the gate that is set when it is made. */
  permissionGate: Promise<void> | null;
  nativeStartGate: Promise<void> | null;
  nativeStopGate: Promise<void> | null;
  hasStartedGate: Promise<void> | null;
  /** Whose token the API client currently carries (null: whoever is signed in). */
  tokenUser: number | null;
};

function fresh(): World {
  return {
    mem: new Map(),
    ops: 0,
    crashAtOp: null,
    crashKey: null,
    crashKeySkip: 0,
    onRead: null,
    onWrite: null,
    onAnswer: null,
    online: true,
    sessionCreateFails: false,
    nextSessionId: 502,
    ingestFailures: 0,
    lostAnswers: 0,
    finalizeFailures: 0,
    patchFailures: 0,
    onIngestRequest: null,
    onFinalizeRequest: null,
    onPatchRequest: null,
    serverOwners: new Map(),
    batches: [],
    finalized: new Map(),
    finalizeCalls: [],
    finalizeEnds: [],
    patches: [],
    gets: [],
    events: [],
    taskHandler: null,
    deliveryTask: null,
    locationStarts: 0,
    notification: [],
    locationStops: 0,
    taskRegistered: false,
    locationStartFails: false,
    gate: null,
    patchGate: null,
    locationDenied: false,
    backgroundDenied: false,
    servicesOff: false,
    approximate: false,
    lastKnown: null,
    sessionCreates: 0,
    onSessionCreate: null,
    sessionCreateAttempts: 0,
    sessionAnswer: null,
    idPerStartTime: null,
    sessionBodies: [],
    permissionGate: null,
    nativeStartGate: null,
    nativeStopGate: null,
    hasStartedGate: null,
    tokenUser: null,
  };
}

export function world(): World {
  const g = globalThis as unknown as { __gpsWorld?: World };
  if (!g.__gpsWorld) g.__gpsWorld = fresh();
  return g.__gpsWorld;
}

export function resetWorld(): World {
  const g = globalThis as unknown as { __gpsWorld?: World };
  g.__gpsWorld = fresh();
  return g.__gpsWorld;
}

export const KILLED = 'PROCESS_KILLED';

function tick(key: string, value?: string): void {
  const w = world();
  w.onWrite?.(key);
  w.ops += 1;
  if (w.crashAtOp !== null && w.ops === w.crashAtOp) {
    // The app goes on when the time of the ride cannot be noted (#875), but a killed process does
    // not: this write is lost and the next one kills it for good. The store is the same.
    const isNote = key === 'ride_clock_anchor' && value !== undefined && 'last' in JSON.parse(value);
    w.crashAtOp = isNote ? w.crashAtOp + 1 : null;
    throw new Error(KILLED);
  }
  if (w.crashKey === key) {
    if (w.crashKeySkip > 0) {
      w.crashKeySkip -= 1;
    } else {
      w.crashKey = null;
      throw new Error(KILLED);
    }
  }
}

const storage = {
  getString: (k: string) => {
    world().onRead?.(k);
    return world().mem.get(k) ?? undefined;
  },
  set: (k: string, v: string) => {
    tick(k, v);
    world().mem.set(k, v);
  },
  delete: (k: string) => {
    tick(k);
    world().mem.delete(k);
  },
};

function httpError(status: number): Error {
  const e = new Error(`HTTP ${status}`) as Error & { response?: unknown };
  e.response = { status };
  return e;
}

export const factories = {
  /** `onOpen`: what the version of the app does when its process opens the store, once (#875). */
  encryptedStorage: (
    onOpen: (opened: typeof storage) => void = (opened) =>
      (require('../../../src/services/rideClock') as typeof import('../../../src/services/rideClock')).noteOpenRideTime(opened),
  ) => {
    let open = false;
    return {
      initializeGpsStorage: async () => {
        if (!open) {
          open = true;
          onOpen(storage);
        }
        return storage;
      },
      getGpsStorage: () => storage,
      __setGpsStorageForTests: () => undefined,
    };
  },
  location: () => ({
    Accuracy: { BestForNavigation: 6, High: 4, Balanced: 3 },
    requestForegroundPermissionsAsync: async () => {
      if (world().permissionGate) await world().permissionGate;
      return { status: world().locationDenied ? 'denied' : 'granted' };
    },
    requestBackgroundPermissionsAsync: async () => ({
      status: world().backgroundDenied ? 'denied' : 'granted',
    }),
    hasServicesEnabledAsync: async () => {
      if (world().servicesOff === 'fails') throw new Error('no answer');
      return !world().servicesOff;
    },
    getForegroundPermissionsAsync: async () => ({
      status: world().locationDenied ? 'denied' : 'granted',
      android: { accuracy: world().approximate ? 'coarse' : 'fine' },
    }),
    getLastKnownPositionAsync: async () => world().lastKnown?.() ?? null,
    startLocationUpdatesAsync: async (
      _task: string,
      options?: { foregroundService?: { notificationTitle?: string; notificationBody?: string } },
    ) => {
      const shown = options?.foregroundService;
      world().notification = [shown?.notificationTitle ?? '', shown?.notificationBody ?? ''];
      if (world().nativeStartGate) await world().nativeStartGate;
      if (world().locationStartFails) throw new Error('app in the background');
      world().locationStarts += 1;
      world().taskRegistered = true;
      world().events.push('gps:on');
    },
    stopLocationUpdatesAsync: async () => {
      if (world().nativeStopGate) await world().nativeStopGate;
      world().locationStops += 1;
      world().taskRegistered = false;
      world().events.push('gps:off');
    },
    hasStartedLocationUpdatesAsync: async () => {
      if (world().hasStartedGate) await world().hasStartedGate;
      return world().taskRegistered;
    },
  }),
  taskManager: () => ({
    defineTask: (name: string, fn: World['taskHandler']) => {
      if (name === '4velo-ride-delivery') world().deliveryTask = fn;
      else world().taskHandler = fn;
    },
  }),
  netInfo: () => ({
    __esModule: true,
    default: { addEventListener: () => () => undefined, fetch: async () => ({ isConnected: true }) },
  }),
  finalization: () => {
    const actual = jest.requireActual('../../../src/services/gpsFinalization');
    return {
      finalizeActivityWithRetry: (
        id: number,
        dist: number,
        max: number,
        deps: Record<string, unknown>,
      ) => actual.finalizeActivityWithRetry(id, dist, max, { ...deps, sleep: deps.sleep ?? (async () => undefined) }),
    };
  },
  apiClient: () => ({
    getTelemetryIngestToken: async (activityId: number) =>
      world().online
        ? { token: `t${activityId}`, expires_at: '', audience: 'telemetry', activity_id: activityId }
        : null,
    api: {
      get: async (path: string) => {
        const m = /sessions\/(\d+)\/?$/.exec(path);
        const id = Number(m?.[1]);
        const w = world();
        w.gets.push(id);
        w.events.push(`get:${id}`);
        if (!w.online) throw new Error('offline');
        // The real endpoint is scoped to the caller: someone else's ride is a 404.
        // The caller is whoever is signed in right now.
        const { getActiveGpsOwner } = jest.requireActual('../../../src/services/gpsOwner');
        const caller = w.tokenUser !== null ? w.tokenUser : getActiveGpsOwner();
        if (w.serverOwners.get(id) !== caller) throw httpError(404);
        return { data: { id } };
      },
      patch: async (path: string, body: { route_path: [number, number][] }) => {
        const w = world();
        w.onPatchRequest?.();
        if (w.patchGate) await w.patchGate;
        if (w.patchFailures > 0) {
          w.patchFailures -= 1;
          throw new Error('patch failed');
        }
        const m = /sessions\/(\d+)\//.exec(path);
        w.patches.push({ activityId: Number(m?.[1]), coords: body.route_path });
        await w.onAnswer?.('route');
        return { data: {} };
      },
      post: async (path: string, body: { distance?: number; end_time?: string; ride_seconds?: number; elevation_gain_m?: number; type?: string; start_time?: string; client_request_id?: string; event_id?: number }) => {
        const w = world();
        if (/\/api\/activities\/sessions\/?$/.test(path)) {
          w.sessionCreateAttempts += 1;
          w.sessionBodies.push(body);
          if (w.onSessionCreate) await w.onSessionCreate(w.sessionCreateAttempts);
          if (!w.online || w.sessionCreateFails) throw new Error('session create failed');
          w.sessionCreates += 1;
          if (w.sessionAnswer) return { data: w.sessionAnswer(body) };
          if (w.idPerStartTime) {
            const key = body.client_request_id ?? body.start_time ?? '';
            const id = w.idPerStartTime.get(key) ?? w.nextSessionId + w.idPerStartTime.size;
            w.idPerStartTime.set(key, id);
            await w.onAnswer?.('number');
            return { data: { id, start_time: body.start_time } };
          }
          return { data: { id: w.nextSessionId, start_time: body.start_time } };
        }
        const m = /sessions\/(\d+)\/finalize-durable/.exec(path);
        if (!m) throw new Error(`unexpected post ${path}`);
        w.onFinalizeRequest?.();
        if (w.gate) await w.gate;
        if (!w.online) throw new Error('offline');
        if (w.finalizeFailures > 0) {
          w.finalizeFailures -= 1;
          throw new Error('finalize failed');
        }
        const id = Number(m[1]);
        w.finalizeCalls.push(id);
        w.finalizeEnds.push(body.end_time);
        w.events.push(`finalize:${id}`);
        const seqs = w.batches
          .filter((b) => b.activityId === id)
          .flatMap((b) => b.seqs)
          .sort((a, b) => a - b);
        if (seqs.length === 0 || !withoutGaps(seqs)) throw httpError(409);
        if (!w.finalized.has(id)) {
          w.finalized.set(id, { distance: body.distance ?? 0, endTime: body.end_time, rideSeconds: body.ride_seconds, climbM: body.elevation_gain_m });
        }
        await w.onAnswer?.('end');
        return { data: { id } };
      },
    },
  }),
  axios: () => ({
    __esModule: true,
    default: {
      isAxiosError: () => false,
      post: async (
        _url: string,
        body: { packets: Record<string, unknown>[]; client_batch_id: string; activity_id: number | null },
      ) => {
        const w = world();
        w.onIngestRequest?.();
        if (w.gate) await w.gate;
        if (w.ingestFailures > 0) {
          w.ingestFailures -= 1;
          throw new Error('ingest failed');
        }
        w.events.push(`ingest:${body.activity_id}`);
        // Like telemetry: the numbers of a batch go one after another.
        const numbers = body.packets.map((p) => p.seq as number).sort((a, b) => a - b);
        if (body.activity_id != null && !numbers.every((seq, i) => seq > 0 && seq === numbers[0]! + i)) {
          throw httpError(422);
        }
        // The server dedupes by client_batch_id.
        if (!w.batches.some((b) => b.clientBatchId === body.client_batch_id)) {
          w.batches.push({
            activityId: body.activity_id,
            pointActivityIds: body.packets.map((p) => p.activity_id as number | null),
            seqs: body.packets.map((p) => p.seq as number),
            times: body.packets.map((p) => p.timestamp as number),
            lats: body.packets.map((p) => p.lat as number),
            clientBatchId: body.client_batch_id,
          });
        }
        if (w.lostAnswers > 0) {
          w.lostAnswers -= 1;
          throw new Error('no answer');
        }
        await w.onAnswer?.('points');
        return {
          status: 202,
          data: { client_batch_id: body.client_batch_id, acked: true, inserted: body.packets.length },
        };
      },
    },
  }),
};

/**
 * Times of the points on the route the server makes (route_reconciliation.py): in the order of
 * the numbers, and a point that came again with the same time and place counts once.
 */
export function serverRoute(activityId: number): number[] {
  const points = world().batches
    .filter((b) => b.activityId === activityId)
    .flatMap((b) => b.seqs.map((seq, i) => ({ seq, time: b.times![i]!, lat: b.lats![i]! })))
    .sort((a, b) => a.seq - b.seq);
  const first = new Map(points.map((p) => [`${p.time}:${p.lat}`, p.time]));
  return [...first.values()];
}

/** Points recorded after a restart of the process are numbered in a block of their own (#542). */
export const SEQ_BLOCK = 1_000_000;

/** Every block of the sorted numbers goes 1, 2, 3… without a gap or a repetition. */
export function withoutGaps(seqs: number[]): boolean {
  return seqs.every((seq, i) => seq === (seqs[i - 1] ?? 0) + 1 || seq % SEQ_BLOCK === 1)
    && new Set(seqs).size === seqs.length;
}
