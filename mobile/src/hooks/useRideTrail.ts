import { useEffect, useRef, useState } from 'react';
import { EMPTY_TRAIL, readTrail, type RideTrail, type TrailPoint } from '../ride/rideTrail';
import { monotonicNowMs } from '../services/monotonicClock';

export interface RideTrailFacts {
  accountId: number | null;
  rideId: string | null;
  /** `liveCoord` of the screen: a new array is a new reading. */
  coord: TrailPoint | null;
  gpsSignal: boolean;
  paused: boolean;
}

type View = Pick<RideTrail, 'position' | 'segments' | 'gapped'>;

/**
 * Where the map of the ride stands and the line behind it (#719, P6b).
 *
 * Call it in a part that stays mounted while the numbers are shown, or the line gets a gap there.
 * Another ride or account starts with nothing. Both values change only when what is drawn changes,
 * so the map is not moved by the same position read again.
 */
export function useRideTrail({ accountId, rideId, coord, gpsSignal, paused }: RideTrailFacts): View {
  const ride = rideId === null ? null : `${accountId}/${rideId}`;
  const kept = useRef<{ ride: string | null; trail: RideTrail }>({ ride: null, trail: EMPTY_TRAIL });
  const [shown, setShown] = useState<View & { ride: string | null }>({ ...EMPTY_TRAIL, ride: null });

  useEffect(() => {
    const before = kept.current.ride === ride ? kept.current.trail : EMPTY_TRAIL;
    const trail = ride === null ? EMPTY_TRAIL : readTrail(before, { coord, paused, gpsSignal }, monotonicNowMs());
    kept.current = { ride, trail };
    const { position, segments, gapped } = trail;
    // The time of a reading is known only here, never during a render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setShown((now) =>
      now.ride === ride && now.position === position && now.segments === segments && now.gapped === gapped
        ? now
        : { ride, position, segments, gapped },
    );
  }, [ride, coord, gpsSignal, paused]);

  // Never the line of another ride, also in the render before the effect.
  return shown.ride === ride ? shown : EMPTY_TRAIL;
}
