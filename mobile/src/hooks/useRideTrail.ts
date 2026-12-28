import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { leaveRecordedLine, recordedLine, rideKey, watchRecordedLine } from '../ride/recordedLine';
import { EMPTY_TRAIL, beganWithRide, readTrail, type RideTrail, type TrailPoint } from '../ride/rideTrail';
import { monotonicNowMs } from '../services/monotonicClock';

export interface RideTrailFacts {
  accountId: number | null;
  rideId: string | null;
  /** `liveCoord` of the screen: a new array is a new reading. */
  coord: TrailPoint | null;
  gpsSignal: boolean;
  paused: boolean;
  distanceKm: number;
}

/** `fromStart`: the line has the beginning of the ride. */
type View = Pick<RideTrail, 'position' | 'segments' | 'gapped'> & { fromStart: boolean };
const EMPTY: View & { ride: string | null } = { ...EMPTY_TRAIL, fromStart: true, ride: null };
type TrailView = View & { recorded: boolean };

/**
 * Where the map of the ride stands and the line behind it (#719, P6b).
 *
 * Call it in a part that stays mounted while the numbers are shown, or the line gets a gap there.
 * Another ride or account starts with nothing. Both values change only when what is drawn changes,
 * so the map is not moved by the same position read again.
 *
 * The line is the one of the recording (#964). Until that has one, and after an error of it, it is
 * made of the readings of this screen, with a gap behind every dark screen; `recorded` tells which.
 */
export function useRideTrail({ accountId, rideId, coord, gpsSignal, paused, distanceKm }: RideTrailFacts): TrailView {
  const ride = rideId === null ? null : rideKey(accountId, rideId);
  const line = useSyncExternalStore(watchRecordedLine, recordedLine, recordedLine);
  const kept = useRef<{ ride: string | null; trail: RideTrail }>({ ride: null, trail: EMPTY_TRAIL });
  const [shown, setShown] = useState(EMPTY);

  useEffect(() => {
    const before = kept.current.ride === ride ? kept.current.trail : EMPTY_TRAIL;
    const trail = ride === null ? EMPTY_TRAIL : readTrail(before, { coord, paused, gpsSignal }, monotonicNowMs());
    kept.current = { ride, trail };
    const { position, segments, gapped } = trail;
    // The time of a reading is known only here, never during a render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setShown((now) => {
      if (now.ride === ride && now.position === position && now.segments === segments && now.gapped === gapped) return now;
      const begins = now.ride !== ride || now.segments.length === 0;
      return { ride, position, segments, gapped, fromStart: begins ? beganWithRide(segments, distanceKm * 1000) : now.fromStart };
    });
  }, [ride, coord, gpsSignal, paused, distanceKm]);

  // STOP, or a session that ended: the store knows which.
  useEffect(() => leaveRecordedLine, [ride]);

  // Never the line of another ride, also in the render before the effect.
  const { position, segments, gapped, fromStart } = shown.ride === ride ? shown : EMPTY;
  // The screen decides whether there is a position of this ride yet.
  if (line === null || line.ride !== ride || position === null) return { position, segments, gapped, fromStart, recorded: false };
  return { position: line.segments.at(-1)!.at(-1)!, segments: line.segments, gapped: line.gapped, fromStart: line.fromStart, recorded: true };
}
