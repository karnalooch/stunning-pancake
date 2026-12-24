/**
 * Requests of a ride on their way to the server: points, the ride's number, its route and its
 * end (#884). The renewal of the session counts too: a new token that was not stored would sign
 * the rider out, and the ride would wait for them. A restart into a fix waits for these, each
 * from being sent until what came of it is in the phone. Waiting for a turn, for the network or
 * before a repetition is not a request and holds nothing back.
 *
 * Only appUpdate.ts reads this. START and the sending never do.
 */
let open = 0;

export interface RideRequest {
  /** Sent now. Again after `done`: a repetition. Twice in a row counts once. */
  begin(): void;
  /** Its result is stored, or it is given up for now. Safe to call at any time. */
  done(): void;
}

/** One sender's requests, one after another. Whoever takes it calls `done` in a `finally`. */
export function rideRequest(): RideRequest {
  let counted = false;
  return {
    begin() {
      if (counted) return;
      counted = true;
      open += 1;
    },
    done() {
      if (!counted) return;
      counted = false;
      open -= 1;
    },
  };
}

/** A request together with the storing of its result. */
export async function asRideRequest<T>(send: () => Promise<T>): Promise<T> {
  const request = rideRequest();
  request.begin();
  try {
    return await send();
  } finally {
    request.done();
  }
}

export const isRideRequestInFlight = () => open > 0;
