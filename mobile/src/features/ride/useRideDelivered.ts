import { useEffect, useState } from 'react';
import { hasRideWaitingToBeSent, isRideWaitingToBeSent } from '../../services/GpsSyncManager';
import type { RideFinishState } from './model/RideFinishState';

/** The app sends on its own in the background; the open summary looks this often. */
export const DELIVERY_CHECK_MS = 3000;

/**
 * Has the ride of an open summary been sent and finished since it was shown?
 *
 * Only reads the queue. After STOP it is asked about this very ride, which was put there
 * for sure: another ride that waits longer says nothing about this one (#443).
 * A ride found after a restart has no number here, so the whole account is asked, and true
 * comes only after something was SEEN waiting and then gone: a ride that could not even be
 * queued must never be shown as sent. For the same reason a ride whose STOP failed is not
 * followed at all.
 */
export function useRideDelivered(finishState: RideFinishState, userId: number | null): boolean {
  const [delivered, setDelivered] = useState<RideFinishState | null>(null);

  useEffect(() => {
    if (finishState.kind === 'durable-success' || userId == null) return undefined;
    if (finishState.kind === 'recovery-required' && finishState.summary) return undefined;
    const rideId = finishState.kind === 'pending-finalization' ? finishState.rideId : undefined;
    let seenWaiting = rideId !== undefined;
    const check = () => {
      let waiting: boolean;
      try {
        waiting = rideId === undefined ? hasRideWaitingToBeSent(userId) : isRideWaitingToBeSent(rideId);
      } catch {
        return; // unreadable store: not known, asked again later
      }
      if (waiting) {
        seenWaiting = true;
      } else if (seenWaiting) {
        clearInterval(timer);
        setDelivered(finishState);
      }
    };
    const timer = setInterval(check, DELIVERY_CHECK_MS);
    check();
    return () => clearInterval(timer);
  }, [finishState, userId]);

  return delivered === finishState;
}
