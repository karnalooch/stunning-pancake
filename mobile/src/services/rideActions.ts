/**
 * Start, pause, resume and STOP while they are being done (#560). Until they end, the store
 * does not say yet what the ride is: during START there is no ride in it, during STOP it is
 * no longer running but the app still closes it. The app must not be reloaded then.
 */
let running = 0;
let count = 0;
let restarting = false;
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

/** START came when the app was already being restarted into a fix. */
export class AppRestartingError extends Error {
  constructor() {
    super('The app is being restarted');
    this.name = 'AppRestartingError';
  }
}

/** A START without the server could not put the ride on the phone (the table of numbers cannot be written). */
export class LocalRideNotSavedError extends Error {
  constructor() {
    super('The ride could not be saved on the phone');
    this.name = 'LocalRideNotSavedError';
  }
}

/** Set together with the last look at the ride, so that no ride can begin in between. */
export const setAppRestarting = (now: boolean) => {
  restarting = now;
};
export const isAppRestarting = () => restarting;

export function subscribeRideActions(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
