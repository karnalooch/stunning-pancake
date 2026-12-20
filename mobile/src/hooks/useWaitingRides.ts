import { useCallback, useEffect, useRef, useState } from 'react';
import { getActiveGpsOwner, subscribeActiveGpsOwner } from '../services/gpsOwner';
import { lastMomentOfWaitingRides } from '../services/GpsSyncManager';
import { useRefreshOnFocus } from './useRefreshOnFocus';

function read(): number | null {
  const owner = getActiveGpsOwner();
  try {
    return owner == null ? null : lastMomentOfWaitingRides(owner);
  } catch {
    return null; // unreadable store: not known, so not said
  }
}

/**
 * Finished rides of this account that the server does not have yet: the last moment (ms)
 * recorded in them, null when none waits.
 *
 * The answer takes reading the whole buffer and queue, and an open tab is drawn again
 * every second during a ride. So they are read only on the first opening, on coming back,
 * after a change of `sendingOverdue` (does anything wait longer than usual) and of the
 * account. `onSent` is called when the waiting rides are gone while the tab stays open.
 */
export function useWaitingRides(sendingOverdue: boolean, onSent: () => unknown): number | null {
  const [seen, setSeen] = useState(() => ({ sendingOverdue, waiting: read() }));
  let current = seen;
  if (seen.sendingOverdue !== sendingOverdue) {
    current = { sendingOverdue, waiting: read() };
    setSeen(current);
  }
  const again = useCallback(() => setSeen((before) => ({ ...before, waiting: read() })), []);
  useRefreshOnFocus(again);
  useEffect(() => subscribeActiveGpsOwner(again), [again]);

  const last = useRef(seen);
  const sent = useRef(onSent);
  useEffect(() => {
    sent.current = onSent;
  }, [onSent]);
  useEffect(() => {
    const before = last.current;
    last.current = seen;
    if (before.sendingOverdue !== seen.sendingOverdue && before.waiting != null && seen.waiting == null) {
      void sent.current();
    }
  }, [seen]);
  return current.waiting;
}
