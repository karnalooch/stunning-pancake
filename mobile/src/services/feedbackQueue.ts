/**
 * Reports written by riders (#557): saved encrypted on the phone first, then sent on their own.
 *
 * Separate from GPS delivery: own store, own timer, own waits, and nothing is sent during a
 * ride. Each report belongs to the account that wrote it and leaves the phone only while that
 * account is signed in and confirmed by the server. The id made here is the same at every
 * attempt, so a repeated one does not become a second report.
 */
import { API_PATHS_FULL } from '@4velo/api-client';
import * as Crypto from 'expo-crypto';
import { startSessionRetry } from '../bootstrap/sessionRetry';
import { api } from './apiClient';
import { NetworkAppError } from './appError';
import type { FeedbackDiagnostics } from './feedbackDiagnostics';
import { deleteDraft, deleteForeignDrafts } from './feedbackDraft';
import { openFeedbackStorage } from './feedbackStorage';
import {
  captureGpsDeliveryContext,
  getActiveGpsOwner,
  isGpsDeliveryContextCurrent,
  subscribeActiveGpsOwner,
} from './gpsOwner';
import { isRideTrackingActive } from './GpsSyncManager';
import type { AppMmkvStorage } from './mmkvStorage';
import { serverWaitLeftMs } from './serverWait';

export const FEEDBACK_MAX_LENGTH = 4000;
/** Waiting reports of one account; more than that is not somebody reporting. */
const MAX_WAITING = 20;
/** Reports and drafts of an account that has not come back are not kept for ever. */
const FOREIGN_KEPT_MS = 30 * 24 * 60 * 60_000;
const RETRY_MAX_GAP_MS = 5 * 60_000;
const MAX_WAIT_MS = 60 * 60_000;
/** The server did not take the text; repeating the same will not help. */
const REFUSALS = [400, 413, 422];
/** No such address on this server, or the way there is closed: ask rarely. */
const NOT_HERE = [403, 404, 405];

export type FeedbackCategory = 'BUG' | 'OTHER' | 'FEATURE';
export type FeedbackScreen = 'settings' | 'ride_summary';
export interface FeedbackDraft {
  category: FeedbackCategory;
  message: string;
  screen: FeedbackScreen;
  /** Null: the rider switched it off. */
  diagnostics: FeedbackDiagnostics | null;
}
export interface FeedbackReport extends FeedbackDraft {
  id: string;
  owner: number;
  savedAt: number;
  state: 'waiting' | 'refused';
}
export type FeedbackSaved = { id: string } | 'full' | 'failed';

const PREFIX = 'report:';
/** As the server takes it; half of an emoji cut at the limit would be refused. */
const cleanMessage = (text: string) =>
  text.replace(/\0/g, '').trim().slice(0, FEEDBACK_MAX_LENGTH).replace(/[\uD800-\uDBFF]$/, '');

const listeners = new Set<() => void>();
const changed = () => listeners.forEach((cb) => cb());

function readAll(storage: AppMmkvStorage): FeedbackReport[] {
  return storage
    .getAllKeys()
    .filter((key) => key.startsWith(PREFIX))
    .flatMap((key) => {
      try {
        const report = JSON.parse(storage.getString(key) ?? 'null') as FeedbackReport | null;
        return report ? [report] : [];
      } catch {
        return [];
      }
    })
    .sort((a, b) => a.savedAt - b.savedAt);
}

/** Reports of the signed-in account, the oldest first. */
export async function getFeedbackReports(): Promise<FeedbackReport[]> {
  const storage = await openFeedbackStorage();
  const owner = getActiveGpsOwner();
  return storage && owner != null ? readAll(storage).filter((report) => report.owner === owner) : [];
}

export function subscribeFeedback(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** `owner`: the account that was signed in when the rider opened the form. */
export async function saveFeedback(draft: FeedbackDraft, owner: number | null): Promise<FeedbackSaved> {
  const storage = await openFeedbackStorage();
  if (!storage || owner == null || getActiveGpsOwner() !== owner) return 'failed';
  const waiting = readAll(storage).filter((report) => report.owner === owner && report.state === 'waiting');
  if (waiting.length >= MAX_WAITING) return 'full';
  const report: FeedbackReport = {
    ...draft,
    message: cleanMessage(draft.message),
    id: Crypto.randomUUID(),
    owner,
    savedAt: Date.now(),
    state: 'waiting',
  };
  const raw = JSON.stringify(report);
  try {
    storage.set(PREFIX + report.id, raw);
    if (storage.getString(PREFIX + report.id) !== raw) return 'failed';
    // In one go: the text is now a report, not a draft any more.
    deleteDraft(storage, owner);
  } catch {
    return 'failed';
  }
  changed();
  void kick();
  return { id: report.id };
}

export async function deleteFeedback(id: string): Promise<void> {
  (await openFeedbackStorage())?.delete(PREFIX + id);
  changed();
}

/** A login page of a public Wi-Fi answers 200 too; only the server names the report. */
function isAccepted(data: unknown, id: string): boolean {
  const body = data as { report_id?: unknown; status?: unknown } | null;
  // The server from before #557 does not repeat the id.
  return body?.report_id === id || (body?.report_id === undefined && body?.status === 'received');
}

/** The server asked to wait; also a new report does not go round it. */
let notBefore = 0;
const waitLeftMs = () => {
  const left = notBefore - Date.now();
  // More than the maximum: the phone clock was moved back.
  return Math.max(left > 0 && left <= MAX_WAIT_MS ? left : 0, serverWaitLeftMs());
};
const waitFor = (ms: number) => {
  const wait = Math.min(ms, MAX_WAIT_MS);
  notBefore = Date.now() + wait;
  return wait;
};

/** The last attempt was held by the server, not by a missing connection. */
let heldByServer = false;
const setHeldByServer = (held: boolean) => {
  if (held === heldByServer) return;
  heldByServer = held;
  changed();
};
export const isFeedbackHeldByServer = () => heldByServer;

/** Null: nothing left to send. A number: try again, not sooner than after so long. */
async function sendWaiting(): Promise<number | null> {
  if (getActiveGpsOwner() == null) return null;
  const ctx = captureGpsDeliveryContext();
  const storage = await openFeedbackStorage();
  if (!storage) return null;
  const all = readAll(storage);
  const tooOld = Date.now() - FOREIGN_KEPT_MS;
  for (const report of all) {
    if (report.owner !== getActiveGpsOwner() && report.savedAt < tooOld) storage.delete(PREFIX + report.id);
  }
  deleteForeignDrafts(storage, getActiveGpsOwner(), tooOld);
  const mine = all.filter((report) => report.owner === getActiveGpsOwner() && report.state === 'waiting');
  if (mine.length === 0) return null;
  // Signed in from memory, without the server: nothing may be sent yet.
  if (!ctx) return 0;

  for (const { id, category, message, screen, diagnostics } of mine) {
    if (isRideTrackingActive()) return 0;
    const wait = waitLeftMs();
    if (wait > 0) {
      setHeldByServer(true);
      return wait;
    }
    // Deleted or changed meanwhile.
    if (!storage.contains(PREFIX + id)) continue;
    // Nothing may stand between this check and the request.
    if (!isGpsDeliveryContextCurrent(ctx)) return 0;
    try {
      const { data } = await api.post<unknown>(API_PATHS_FULL.betaFeedback, {
        report_id: id,
        category,
        message,
        screen,
        diagnostics,
      });
      setHeldByServer(false);
      if (!isAccepted(data, id)) return 0;
      storage.delete(PREFIX + id);
      changed();
    } catch (error) {
      const context = error instanceof NetworkAppError ? error.context : undefined;
      const status = Number(context?.status);
      setHeldByServer(status > 0);
      if (!REFUSALS.includes(status)) {
        if (NOT_HERE.includes(status)) return waitFor(MAX_WAIT_MS);
        return waitFor(Number(context?.retryAfterMs) || 0);
      }
      const raw = storage.getString(PREFIX + id);
      if (raw) storage.set(PREFIX + id, JSON.stringify({ ...(JSON.parse(raw) as FeedbackReport), state: 'refused' }));
      changed();
    }
  }
  return null;
}

let sending: Promise<number | null> | null = null;
/** One attempt at a time, so the same report is never on its way twice. */
function attempt(): Promise<number | null> {
  sending ??= sendWaiting().finally(() => {
    sending = null;
  });
  return sending;
}

let active = false;
let stopRetry: (() => void) | null = null;

/** Tries now; with something left over it goes on trying by itself. */
async function kick(): Promise<void> {
  if (!active) return;
  if (sending) await sending.catch(() => undefined);
  const wait = await attempt().catch(() => 0);
  if (!active) return;
  stopRetry?.();
  stopRetry =
    wait == null
      ? null
      : startSessionRetry(attempt, wait, { label: '[FEEDBACK] retry', maxGapMs: RETRY_MAX_GAP_MS });
}

/** Runs while somebody is signed in; returns a function that ends it. */
export function startFeedbackDelivery(): () => void {
  active = true;
  const unsubscribe = subscribeActiveGpsOwner((owner) => {
    if (owner != null) void kick();
  });
  void kick();
  return () => {
    active = false;
    unsubscribe();
    stopRetry?.();
    stopRetry = null;
  };
}

/** Test-only: as after a restart of the app. */
export function __resetFeedbackQueueForTests(): void {
  stopRetry?.();
  stopRetry = null;
  active = false;
  sending = null;
  notBefore = 0;
  heldByServer = false;
}
