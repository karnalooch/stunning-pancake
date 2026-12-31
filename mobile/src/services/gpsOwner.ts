/**
 * Which signed-in account may deliver GPS data from this device.
 *
 * The encrypted GPS store (buffer, outbox, finalization and session queues) is
 * shared by every account that signs in on the device, but each record belongs
 * to the account that recorded it. Delivery (telemetry batches, route PATCH,
 * finalization, session creation) is allowed only for the signed-in owner;
 * everything else stays in the store untouched until its owner returns.
 *
 * Every change of the signed-in account advances a session epoch. A delivery
 * loop captures (owner, epoch) when it starts and must re-check both right
 * before every request and after every await, so an account switch in the
 * middle of a retry loop or a back-off wait can never send under the new account.
 *
 * Nobody being the owner has two different meanings:
 *  - signed out (setActiveGpsOwner(null)): a deliberate decision of the rider;
 *  - locked (lockGpsOwner): the session expired or new credentials are being
 *    checked, so who is signed in is simply not known right now. Delivery and
 *    the ride screen are closed, but a ride being recorded keeps recording.
 *
 * An account can also be the owner OFFLINE (setOfflineGpsOwner): it was the last
 * one signed in with the stored tokens and the server cannot be asked now. Its
 * ride can be shown, paused and stopped, but there is no delivery context, so
 * nothing is sent, claimed or finalized until the server confirms the account.
 *
 * Holds only numeric ids, never a token.
 */

export type GpsOwnerChange = 'signed-in' | 'signed-out' | 'locked';
type OwnerListener = (
  owner: number | null,
  previous: number | null,
  change: GpsOwnerChange,
) => void;

let activeOwner: number | null = null;
/** undefined: no account decision yet (including a temporary lock/headless process). */
let recordingOwner: number | null | undefined;
let lastExplicitRecordingOwner: number | null | undefined;
let recordingEpoch = 0;
/** The screens of the app run in this process; they decide who is signed in (useAuthSession). */
let screensDecide = false;
/** The server confirmed activeOwner; without that nothing may be delivered. */
let confirmed = false;
let epoch = 0;
const listeners = new Set<OwnerListener>();

function changeOwner(next: number | null, change: GpsOwnerChange): void {
  const previous = activeOwner;
  activeOwner = next;
  recordingOwner = change === 'locked' ? undefined : next;
  if (change !== 'locked') {
    // A temporary lock/reconfirmation of the same rider is not a GPS boundary.
    if (next === null || (lastExplicitRecordingOwner !== undefined && next !== lastExplicitRecordingOwner)) recordingEpoch += 1;
    lastExplicitRecordingOwner = next;
  }
  // Every sign-out, lock and new credential is a session boundary even when
  // nobody was signed in before it.
  if (next !== previous || next == null) {
    epoch += 1;
    let failed = false;
    listeners.forEach((cb) => {
      try {
        cb(next, previous, change);
      } catch {
        // Every subscriber must see the session boundary, even if an earlier one failed.
        failed = true;
      }
    });
    if (failed) console.warn('[GPS] Account change listener failed');
  }
}

/** An account is signed in, or (null) the rider deliberately signed out. */
export function setActiveGpsOwner(userId: number | null): void {
  const next = typeof userId === 'number' && Number.isFinite(userId) ? userId : null;
  // Confirming the offline owner is not a session boundary: same account, same
  // ride on the screen, so an action in progress stays valid.
  confirmed = next != null;
  changeOwner(next, next == null ? 'signed-out' : 'signed-in');
}

/** The signed-in account is unknown for now (expiry, unverified credentials). */
export function lockGpsOwner(): void {
  confirmed = false;
  changeOwner(null, 'locked');
}

/** The last signed-in account, not confirmed by the server yet (only from locked). */
export function setOfflineGpsOwner(userId: number): void {
  confirmed = false;
  changeOwner(userId, 'signed-in');
}

/** Called once the screens start: from then on no task signs in by itself (rideDeliveryTask.ts). */
export function noteScreensDecideAccount(): void {
  screensDecide = true;
}

export function doScreensDecideAccount(): boolean {
  return screensDecide;
}

export function getActiveGpsOwner(): number | null {
  return activeOwner;
}

/** Monotonic counter of signed-in account changes (including sign-out). */
export function getGpsSessionEpoch(): number {
  return epoch;
}

/** True only when `owner` is a known account and it is the signed-in one. */
export function isActiveGpsOwner(owner: number | null | undefined): boolean {
  return owner != null && activeOwner != null && owner === activeOwner;
}

/** Local recording is allowed through a temporary lock, never for a known different account/logout. */
export function gpsOwnerAllowsRecording(owner: number | null | undefined): boolean {
  return owner != null && (recordingOwner === undefined || recordingOwner === owner);
}

/** Changes only on a real recording-account boundary, not a temporary lock. */
export function getGpsRecordingEpoch(): number {
  return recordingEpoch;
}

/** A captured delivery context stays valid only while owner and epoch are unchanged. */
export type GpsDeliveryContext = { owner: number; epoch: number };

export function captureGpsDeliveryContext(): GpsDeliveryContext | null {
  return activeOwner == null || !confirmed ? null : { owner: activeOwner, epoch };
}

export function isGpsDeliveryContextCurrent(ctx: GpsDeliveryContext | null): boolean {
  return ctx != null && ctx.owner === activeOwner && ctx.epoch === epoch;
}

export function subscribeActiveGpsOwner(cb: OwnerListener): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
