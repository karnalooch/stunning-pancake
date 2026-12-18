/**
 * Which signed-in account may deliver GPS data from this device.
 *
 * The encrypted GPS store (buffer, outbox, finalization and session queues) is
 * shared by every account that signs in on the device, but each record belongs
 * to the account that recorded it. Delivery (telemetry batches, route PATCH,
 * finalization, session creation) is allowed only for the signed-in owner;
 * everything else stays in the store untouched until its owner returns.
 *
 * Holds only a numeric user id, never a token.
 */

let activeOwner: number | null = null;

export function setActiveGpsOwner(userId: number | null): void {
  activeOwner = typeof userId === 'number' && Number.isFinite(userId) ? userId : null;
}

export function getActiveGpsOwner(): number | null {
  return activeOwner;
}

/** True only when `owner` is a known account and it is the signed-in one. */
export function isActiveGpsOwner(owner: number | null | undefined): boolean {
  return owner != null && activeOwner != null && owner === activeOwner;
}
