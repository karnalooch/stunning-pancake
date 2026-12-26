import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { allowMapAgain, armMap, mapState, releaseMap, reportMapError } from '../map/mapCrashGuard';

function watchAppState(changed: () => void) {
  const change = AppState.addEventListener('change', changed);
  return () => change.remove();
}
const isInFront = () => AppState.currentState === 'active';

/**
 * Whether the map may be mounted now (#719, P6a). Nothing uses it yet.
 *
 * `mayMount` is true only after the marker is stored and read back, and only while the map is
 * wanted, its ride is known and the app is in front. The caller mounts the map by it alone,
 * calls `fail` from the error boundary of the map and `allowAgain` from the button.
 */
export function useMapCrashGuard(rideId: string | null, wanted: boolean) {
  const inFront = useSyncExternalStore(watchAppState, isInFront);

  const ride = wanted && inFront ? rideId : null;
  const [armed, setArmed] = useState<string | null>(null);
  /** Counts the failures and the turning on again: each is a reason to ask the guard anew. */
  const [asked, setAsked] = useState(0);
  useEffect(() => {
    if (ride === null || !armMap(ride)) return undefined;
    // The point of it: the write comes first, and only the render after it may mount the map.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setArmed(ride);
    return () => {
      setArmed(null);
      releaseMap();
    };
  }, [ride, asked]);

  const fail = useCallback(() => {
    if (rideId === null) return;
    reportMapError(rideId);
    setAsked((n) => n + 1);
  }, [rideId]);

  const allowAgain = useCallback(
    (paused: boolean | null) => {
      if (allowMapAgain(paused === null ? null : { rideId, paused })) setAsked((n) => n + 1);
    },
    [rideId],
  );

  return { mayMount: ride !== null && armed === ride, state: mapState(rideId), fail, allowAgain };
}
