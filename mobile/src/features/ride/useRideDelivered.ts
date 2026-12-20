import { useEffect, useState } from 'react';
import { hasRideWaitingToBeSent } from '../../services/GpsSyncManager';
import type { RideFinishState } from './model/RideFinishState';

/** The app sends on its own in the background; the open summary looks this often. */
export const DELIVERY_CHECK_MS = 3000;

/**
 * Has the ride of an open summary been sent and finished since it was shown?
 *
 * Only reads the queue. True only after it was SEEN waiting and then gone: a ride
 * that could not even be queued must never be shown as sent. The queue is asked
 * about the whole account, so a ride whose STOP failed is not followed at all:
 * what was seen waiting and then gone could be another ride.
 */
export function useRideDelivered(finishState: RideFinishState, userId: number | null): boolean {
  const [delivered, setDelivered] = useState<RideFinishState | null>(null);

  useEffect(() => {
    if (finishState.kind === 'durable-success' || userId == null) return undefined;
    if (finishState.kind === 'recovery-required' && finishState.summary) return undefined;
    // The sending may end between STOP and this first look.
    let seenWaiting = finishState.kind === 'pending-finalization' && finishState.sending === true;
    const check = () => {
      let waiting: boolean;
      try {
        waiting = hasRideWaitingToBeSent(userId);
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
