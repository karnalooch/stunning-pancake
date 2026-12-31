import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  getActiveGpsOwner,
  getGpsSessionEpoch,
  isGpsDeliveryContextCurrent,
  subscribeActiveGpsOwner,
  type GpsDeliveryContext,
} from '../services/gpsOwner';
import { listWaitingRides, type WaitingRide } from '../services/waitingRides';
import { useWhileShown } from './useWhileShown';

/** The app ends and sends rides on its own in the background; the open list looks this often. */
export const WAITING_LIST_CHECK_MS = 5000;

type WaitingSnapshot = GpsDeliveryContext & { rides: WaitingRide[] };

/** Null when no account can be shown or its queue cannot be read. */
function read(): WaitingSnapshot | null {
  const owner = getActiveGpsOwner();
  if (owner === null) return null;
  const session = { owner, epoch: getGpsSessionEpoch() };
  try {
    const rides = listWaitingRides(owner);
    return rides !== null && isGpsDeliveryContextCurrent(session) ? { ...session, rides } : null;
  } catch {
    return null;
  }
}

/**
 * Stopped rides of this account still to be sent. Looked for also while there are none: a ride may
 * end, or the store of the rides open, after the list was shown. `onSent`: one of them is gone.
 */
export function useWaitingRideList(onSent: () => unknown): WaitingRide[] {
  const epoch = useSyncExternalStore(subscribeActiveGpsOwner, getGpsSessionEpoch);
  const [shown, setShown] = useState(read);
  // Keep the last confirmed read for delivery detection only when a read in its session fails.
  const lastRead = useRef(shown);
  const show = useCallback((next: WaitingSnapshot | null) => {
    if (next || !isGpsDeliveryContextCurrent(lastRead.current)) lastRead.current = next;
    setShown((previous) => previous?.owner === next?.owner && previous?.epoch === next?.epoch &&
      JSON.stringify(previous?.rides) === JSON.stringify(next?.rides) ? previous : next);
  }, []);

  useEffect(() => {
    if (lastRead.current?.epoch !== epoch) show(read());
  }, [epoch, show]);

  useWhileShown(true, WAITING_LIST_CHECK_MS, () => {
    const next = read();
    const previous = lastRead.current;
    show(next);
    if (next && previous?.owner === next.owner && previous.epoch === next.epoch &&
        isGpsDeliveryContextCurrent(next) && previous.rides.some((ride) => !next.rides.some(({ id }) => id === ride.id))) {
      void onSent();
    }
  });

  return shown && isGpsDeliveryContextCurrent(shown) ? shown.rides : [];
}
