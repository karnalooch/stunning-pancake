/**
 * GPS telemetry upload — HTTP batch ingest, outbox, Retry-After, single-flight per activity.
 */

import axios from 'axios';
import { firebaseCapture } from './FirebaseService';
import { getTelemetryIngestToken } from './apiClient';
import { ensureServerId, isLocalRideId, refusedLocalRides, rideNumbersWaiting } from './rideIds';
import { rideRequest, type RideRequest } from './rideRequests';
import { postTelemetryBatchViaWs, WS_INGEST_ENABLED } from './gpsWsIngest';
import {
  appendToOutbox,
  createClientBatchId,
  ensureBufferSchema,
  cappedIngestPause,
  getIngestPauseUntil,
  GpsPoint,
  isIngestPaused,
  loadBuffer,
  loadOutbox,
  loadPendingFinalizations,
  ownerOfOutboxEntry,
  OutboxEntry,
  pendingPointCount,
  pendingPointCountForOwner,
  reconcileBufferWithOutbox,
  renumberAfterLoss,
  removeOutboxEntry,
  removePointsFromBuffer,
  sameSeqBlock,
  splitMixedBatches,
  setIngestPauseUntil,
  updateOutboxEntry,
} from './gpsSyncStorage';
import {
  __setGpsStorageForTests,
  getGpsStorage,
  initializeGpsStorage,
} from './gpsEncryptedStorage';
import {
  parseIngestAck,
  type IngestAckResult,
} from './gpsIngestAck';
import { ActivitySerialQueue } from './gpsActivityQueue';
import { claimUnownedGpsData } from './gpsLegacyOwnership';
import {
  captureGpsDeliveryContext,
  getActiveGpsOwner,
  getGpsSessionEpoch,
  isActiveGpsOwner,
  isGpsDeliveryContextCurrent,
  type GpsDeliveryContext,
} from './gpsOwner';

import { TELEMETRY_URL } from './gpsTelemetryUrl';
import { measureAsync } from './performanceBudget';
import { serverWaitLeftMs } from './serverWait';
import { waitOnScreen } from './waitOnScreen';

export { TELEMETRY_URL, parseIngestAck, __setGpsStorageForTests, getGpsStorage };
export type { IngestAckResult };

export const MAX_RETRIES = 5;
export const MAX_UPLOAD_BATCH_POINTS = 500;
/** Answers about the batch itself (conflict, too large, invalid), not about the server. */
const BATCH_REFUSED = new Set([400, 409, 413, 422]);

let _ingestPauseUntil = 0;
let _lastAckAt: number | null = null;
const _activityUploadQueue = new ActivitySerialQueue();

function applyGlobalIngestPause(headers: Record<string, unknown> | undefined): void {
  if (!headers) return;
  const retryAfter = headers['retry-after'] ?? headers['Retry-After'];
  const retrySec =
    typeof retryAfter === 'string'
      ? parseInt(retryAfter, 10)
      : typeof retryAfter === 'number'
        ? retryAfter
        : 0;
  if (!retrySec || !Number.isFinite(retrySec)) return;
  const until = Date.now() + retrySec * 1000;
  _ingestPauseUntil = Math.max(cappedIngestPause(_ingestPauseUntil), cappedIngestPause(until));
  const storage = getGpsStorage();
  if (storage) setIngestPauseUntil(storage, until);
}

export function isGlobalIngestPaused(): boolean {
  _ingestPauseUntil = cappedIngestPause(_ingestPauseUntil);
  if (_ingestPauseUntil > Date.now()) return true;
  const storage = getGpsStorage();
  return storage ? isIngestPaused(storage) : false;
}

export function getLastAckAt(): number | null {
  return _lastAckAt;
}

export function getGpsSyncStatus(): {
  pendingPoints: number;
  ingestPaused: boolean;
  pauseUntil: number;
  lastAckAt: number | null;
  /** Rides of this account the server refused to number; they are asked about again later. */
  refusedRides: number;
  /** Rides started without a number from the server that wait for the network. */
  ridesWaitingForNumber: number;
} {
  const storage = getGpsStorage();
  _ingestPauseUntil = cappedIngestPause(_ingestPauseUntil);
  return {
    ridesWaitingForNumber: storage ? rideNumbersWaiting(storage, getActiveGpsOwner()) : 0,
    refusedRides: storage ? refusedLocalRides(storage, getActiveGpsOwner()).length : 0,
    pendingPoints: storage ? pendingPointCountForOwner(storage, getActiveGpsOwner()) : 0,
    ingestPaused: isGlobalIngestPaused(),
    pauseUntil: Math.max(_ingestPauseUntil, storage ? getIngestPauseUntil(storage) : 0),
    lastAckAt: _lastAckAt,
  };
}

async function postTelemetryBatch(
  points: GpsPoint[],
  clientBatchId: string,
  ctx: GpsDeliveryContext | null,
): Promise<IngestAckResult> {
  const notAcked: IngestAckResult = { acked: false, inserted: 0 };
  if (!isGpsDeliveryContextCurrent(ctx)) return notAcked;
  if (!TELEMETRY_URL) {
    if (__DEV__) {
      console.warn('[GPS] Missing EXPO_PUBLIC_TELEMETRY_URL, skipping telemetry ingest.');
    }
    return { acked: false, inserted: 0 };
  }
  // A ride the server has not numbered yet is numbered here, where it leaves the phone (#788):
  // the points stay as they are stored, the ones sent carry the server's number and key.
  const localId = points[0]?.activity_id;
  if (isLocalRideId(localId)) {
    const storage = getGpsStorage();
    if (!storage || serverWaitLeftMs() > 0) return notAcked;
    const serverId = await ensureServerId(storage, localId, ctx?.owner ?? null);
    if (serverId == null || !isGpsDeliveryContextCurrent(ctx)) return notAcked;
    points = points.map((p) => ({
      ...p,
      activity_id: serverId,
      idempotency_key: `${serverId}:${p.timestamp}:${p.seq ?? 'na'}`,
    }));
  }
  const activityId = points[0]?.activity_id ?? null;
  const maxSeq = points.reduce(
    (m, p) => (p.seq != null ? Math.max(m, p.seq) : m),
    -1,
  );
  // Telemetry middleware rejects JWTs whose ``aud`` does not match
  // ``telemetry`` once TELEMETRY_INGEST_AUDIENCE_REQUIRED=1 is set in the
  // deploy env (default OFF). The Django access token is accepted for
  // ``/api/`` paths but rejected at the telemetry service. Fetching the
  // dedicated token here keeps a single code path for both modes.
  let ingestToken: string | undefined;
  if (activityId != null) {
    if (serverWaitLeftMs() > 0) return notAcked;
    const issued = await getTelemetryIngestToken(activityId);
    if (!issued) {
      if (__DEV__) {
        console.warn(
          `[GPS] No telemetry token for activity ${activityId}; skipping batch.`,
        );
      }
      return { acked: false, inserted: 0 };
    }
    ingestToken = issued.token;
  }
  // The token request awaited: the signed-in account may have changed meanwhile.
  if (!isGpsDeliveryContextCurrent(ctx)) return notAcked;
  if (WS_INGEST_ENABLED) {
    const wsAck = await postTelemetryBatchViaWs(points, maxSeq >= 0 ? maxSeq : null, ingestToken);
    if (wsAck?.acked) return wsAck;
  }
  const res = await measureAsync('gpsIngestLatencyMs', () =>
    axios.post(
      `${TELEMETRY_URL}/api/telemetry/ingest/batch`,
      {
        packets: points,
        client_batch_id: clientBatchId,
        point_count: points.length,
        max_seq: maxSeq >= 0 ? maxSeq : undefined,
        activity_id: activityId,
      },
      {
        timeout: 15_000,
        validateStatus: (s) => s === 202 || s === 201,
        headers: ingestToken ? { Authorization: `Bearer ${ingestToken}` } : undefined,
      },
    ),
  );
  return parseIngestAck(res.data, points.length, clientBatchId);
}

async function uploadPointsWithRetryInner(
  points: GpsPoint[],
  clientBatchId: string,
  ctx: GpsDeliveryContext | null,
  request: RideRequest,
  attempt = 1,
): Promise<IngestAckResult> {
  if (points.length === 0) return { acked: true, inserted: 0 };
  // Direct check before every request and every retry (owner AND session epoch).
  if (!isGpsDeliveryContextCurrent(ctx)) return { acked: false, inserted: 0 };
  try {
    request.begin();
    const ack = await postTelemetryBatch(points, clientBatchId, ctx);
    if (ack.acked) {
      _lastAckAt = Date.now();
      return ack;
    }
    return { acked: false, inserted: 0 };
  } catch (err) {
    let refused = false;
    if (axios.isAxiosError(err)) {
      const status = err.response?.status;
      const headers = err.response?.headers as Record<string, unknown> | undefined;
      if (status === 429 || status === 503) {
        applyGlobalIngestPause(headers);
        return { acked: false, inserted: 0 };
      }
      refused = status != null && BATCH_REFUSED.has(status);
    }
    if (!isGpsDeliveryContextCurrent(ctx)) return { acked: false, inserted: 0 };
    if (attempt < MAX_RETRIES) {
      const jitter = Math.random() * 500;
      const delay = Math.min(2 ** attempt * 1_000, 30_000) + jitter;
      request.done(); // only waiting now
      if (await waitOnScreen(delay)) {
        return uploadPointsWithRetryInner(points, clientBatchId, ctx, request, attempt + 1);
      }
    }
    // The message only: the request in the axios error holds the points.
    firebaseCapture(new Error(err instanceof Error ? err.message : 'unknown'), 'GPS_UPLOAD_FAILED');
    return { acked: false, inserted: 0, refused };
  }
}

export async function uploadPointsWithRetry(
  points: GpsPoint[],
  clientBatchId: string,
  attempt = 1,
): Promise<IngestAckResult> {
  const request = rideRequest();
  try {
    return await uploadBatch(points, clientBatchId, request, attempt);
  } finally {
    request.done();
  }
}

/** The caller ends `request`, after it has stored the result. */
async function uploadBatch(
  points: GpsPoint[],
  clientBatchId: string,
  request: RideRequest,
  attempt: number,
): Promise<IngestAckResult> {
  if (points.length === 0) return { acked: true, inserted: 0 };
  if (isGlobalIngestPaused()) {
    return { acked: false, inserted: 0 };
  }

  // Delivery is bound to the account signed in NOW and to this session epoch.
  // Every point must belong to that account; otherwise nothing is sent.
  const ctx = captureGpsDeliveryContext();
  if (!ctx || points.some((p) => p.user_id !== ctx.owner)) return { acked: false, inserted: 0 };

  const activityId = points[0]?.activity_id;
  if (activityId != null) {
    return _activityUploadQueue.run(activityId, () =>
      uploadPointsWithRetryInner(points, clientBatchId, ctx, request, attempt),
    );
  }
  return uploadPointsWithRetryInner(points, clientBatchId, ctx, request, attempt);
}

type Delivery = { epoch: number; done: Promise<IngestAckResult> };
/** Batches being sent right now, by client_batch_id. */
const _inFlight = new Map<string, Delivery>();

/**
 * Is any batch being delivered, also when it waits before a repetition? For the sending with the
 * screen off; a restart into a fix asks isRideRequestInFlight (rideRequests.ts).
 */
export const isGpsUploadInFlight = () => _inFlight.size > 0;

const undelivered = (): IngestAckResult => ({ acked: false, inserted: 0 });

async function sendStoredBatch(entry: OutboxEntry, firstAttempt: number): Promise<IngestAckResult> {
  const storage = getGpsStorage();
  if (!storage) return undelivered();
  const id = entry.client_batch_id;
  updateOutboxEntry(storage, id, { state: 'syncing' });
  const request = rideRequest();
  try {
    const ack = await uploadBatch(entry.points, id, request, firstAttempt);
    if (ack.acked) {
      updateOutboxEntry(storage, id, { state: 'acked' });
      removeOutboxEntry(storage, id);
    } else {
      updateOutboxEntry(storage, id, { state: 'pending', attempts: entry.attempts + 1 });
    }
    return ack;
  } finally {
    request.done();
  }
}

/**
 * Deliver one batch that is already stored in the outbox. The background timer,
 * STOP, launch recovery and a new ride may all reach the same batch at once:
 * whoever comes second takes the result of the request already running instead
 * of sending it again. The outbox entry is settled before that request counts
 * as finished, so a later caller finds either the request or its outcome.
 */
async function deliverBatch(entry: OutboxEntry, firstAttempt: number): Promise<IngestAckResult> {
  const storage = getGpsStorage();
  if (!storage) return undelivered();
  const id = entry.client_batch_id;
  for (let running = _inFlight.get(id); running; running = _inFlight.get(id)) {
    const result = await running.done;
    // A request of a session that is over stops half way and decides nothing.
    if (result.acked || running.epoch === getGpsSessionEpoch()) return result;
  }
  // The list this entry came from may be older than its delivery.
  const stored = loadOutbox(storage).find((e) => e.client_batch_id === id);
  if (!stored) return { acked: true, inserted: 0 };
  if (stored.state === 'acked') {
    removeOutboxEntry(storage, id);
    return { acked: true, inserted: 0 };
  }
  if (isGlobalIngestPaused()) return undelivered();

  const delivery: Delivery = {
    epoch: getGpsSessionEpoch(),
    done: sendStoredBatch(stored, firstAttempt).finally(() => _inFlight.delete(id)),
  };
  _inFlight.set(id, delivery);
  return delivery.done;
}

/**
 * Send every stored batch of the signed-in account. When a batch gets no
 * answer, the rest of its ride waits for the next pass: after a long ride
 * without coverage that is hundreds of batches, and each would ask the same
 * silent server. A batch the server refused does not hold the others back.
 */
export async function processGpsOutbox(firstAttempt = 1): Promise<void> {
  await measureAsync('outboxFlushMs', async () => {
    const storage = await initializeGpsStorage();
    if (!storage) return;
    ensureBufferSchema(storage);
    reconcileBufferWithOutbox(storage);
    renumberAfterLoss(storage);
    splitMixedBatches(storage);
    // Older finalization records get their owner stamped before delivery erases the evidence.
    loadPendingFinalizations(storage);
    // Data from older versions has no owner: the server decides whose it is.
    await claimUnownedGpsData();
    if (!captureGpsDeliveryContext()) return; // nobody confirmed as signed in
    // 'acked' entries are included on purpose: a process death between marking
    // a batch acked and removing it must not leave it counted as undelivered.
    // Only the signed-in account's batches leave the device; others wait.
    const pending = loadOutbox(storage).filter((e) => isActiveGpsOwner(ownerOfOutboxEntry(e)));
    const unanswered = new Set<number | null>();
    for (const entry of pending) {
      const ride = entry.activity_id ?? entry.points[0]?.activity_id ?? null;
      if (unanswered.has(ride) && entry.state !== 'acked') continue;
      const ack = await deliverBatch(entry, firstAttempt);
      if (!ack.acked && !ack.refused) unanswered.add(ride);
    }
  });
}

/** Upload one single-activity batch from the buffer. Returns true when it was acked. */
async function uploadNextBufferBatch(firstAttempt: number): Promise<boolean> {
  const storage = await initializeGpsStorage();
  if (!storage) return false;
  ensureBufferSchema(storage);
  reconcileBufferWithOutbox(storage);
  renumberAfterLoss(storage);
  const buffered = loadBuffer(storage);
  if (buffered.length === 0) return false;
  if (isGlobalIngestPaused()) return false;

  // A batch is addressed to one activity (token, activity_id, receipts): never
  // let points of a later ride ride along with an earlier ride's leftovers.
  const owner = captureGpsDeliveryContext()?.owner ?? null;
  const head = owner == null ? undefined : buffered.find((p) => p.user_id === owner);
  if (!head) return false; // nobody confirmed as signed in, or only other accounts' points
  const batchActivityId = head.activity_id ?? null;
  const points = buffered
    .filter(
      (p) =>
        (p.activity_id ?? null) === batchActivityId &&
        p.user_id === owner &&
        sameSeqBlock(p.seq, head.seq),
    )
    .slice(0, MAX_UPLOAD_BATCH_POINTS);
  const clientBatchId = createClientBatchId();
  const activityId = points[0]?.activity_id ?? null;
  const maxSeq = points.reduce(
    (m, p) => (p.seq != null ? Math.max(m, p.seq) : m),
    -1,
  );

  const entry: OutboxEntry = {
    client_batch_id: clientBatchId,
    points: [...points],
    created_at: Date.now(),
    attempts: 0,
    state: 'syncing',
    owner_user_id: owner,
    activity_id: activityId,
    point_count: points.length,
    max_seq: maxSeq >= 0 ? maxSeq : undefined,
  };
  appendToOutbox(storage, entry);
  removePointsFromBuffer(storage, points);

  if ((await deliverBatch(entry, firstAttempt)).acked) return true;
  if (__DEV__) {
    console.warn(
      `[GPS] batch retained in outbox (${points.length} pts), pending=${pendingPointCount(storage)}`,
    );
  }
  return false;
}

/**
 * Drain the buffer batch by batch (each batch holds one activity). Stops at the
 * first batch that is not acked so a failing network is not hammered.
 */
export async function uploadBufferSnapshot(firstAttempt = 1): Promise<void> {
  const storage = await initializeGpsStorage();
  if (!storage) return;
  while (loadBuffer(storage).length > 0) {
    if (!(await uploadNextBufferBatch(firstAttempt))) return;
  }
}

export async function flushGpsUploadQueues(firstAttempt = 1): Promise<void> {
  await processGpsOutbox(firstAttempt);
  await uploadBufferSnapshot(firstAttempt);
}
