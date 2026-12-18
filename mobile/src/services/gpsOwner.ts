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
 * Holds only numeric ids, never a token.
 */

let activeOwner: number | null = null;
let epoch = 0;
const listeners = new Set<(owner: number | null, previous: number | null) => void>();

export function setActiveGpsOwner(userId: number | null): void {
  const next = typeof userId === 'number' && Number.isFinite(userId) ? userId : null;
  const previous = activeOwner;
  activeOwner = next;
  if (next !== previous) {
    epoch += 1;
    listeners.forEach((cb) => cb(next, previous));
  }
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

/** A captured delivery context stays valid only while owner and epoch are unchanged. */
export type GpsDeliveryContext = { owner: number; epoch: number };

export function captureGpsDeliveryContext(): GpsDeliveryContext | null {
  return activeOwner == null ? null : { owner: activeOwner, epoch };
}

export function isGpsDeliveryContextCurrent(ctx: GpsDeliveryContext | null): boolean {
  return ctx != null && ctx.owner === activeOwner && ctx.epoch === epoch;
}

export function subscribeActiveGpsOwner(
  cb: (owner: number | null, previous: number | null) => void,
): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
