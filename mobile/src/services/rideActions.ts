/**
 * Start, pause, resume and STOP while they are being done (#560). Until they end, the store
 * does not say yet what the ride is: during START there is no ride in it, during STOP it is
 * no longer running but the app still closes it. The app must not be reloaded then.
 */
let running = 0;
let count = 0;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((cb) => cb());

export async function asRideAction<T>(action: () => Promise<T>): Promise<T> {
  running += 1;
  count += 1;
  changed();
  try {
    return await action();
  } finally {
    running -= 1;
    changed();
  }
}

export const isRideActionRunning = () => running > 0;
/** Grows with every action: tells whether the rider did anything with a ride meanwhile. */
export const rideActionCount = () => count;

export function subscribeRideActions(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
