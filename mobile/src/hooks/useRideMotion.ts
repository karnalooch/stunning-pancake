import { useCallback, useRef, useState } from 'react';
import * as Location from 'expo-location';
import type { RideController } from '../features/ride/controller/RideController';
import {
  expireMotion,
  FRESH_MS,
  resumeMotion,
  STANDING_BELOW_M,
  STANDING_FOR_MS,
  trackMotion,
  UNKNOWN_MOTION,
  type RideMotion,
} from '../ride/rideMotion';
import { monotonicNowMs } from '../services/monotonicClock';
import { useWhileShown } from './useWhileShown';

const READ_EVERY_MS = 2_000;

type Ride = Pick<RideController, 'isRecording' | 'ridePaused' | 'rideId' | 'liveDistanceKm'>;

/**
 * Whether the ride stands or moves, for the ride screen (#719).
 *
 * Reads the position the phone already knows, as useGpsQuality does: it switches nothing on and
 * recording knows nothing of it. Both values come from the same render, so whoever sees `moving`
 * also has the number of that ride. Every start, resume and other ride begins with nothing known;
 * a time when the screen was off or covered does not (`resumeMotion`), unless the ride got longer.
 */
export function useRideMotion(ride: Ride, shown: boolean): { motion: RideMotion; rideId: string | null } {
  const { rideId, liveDistanceKm } = ride;
  const riding = ride.isRecording && !ride.ridePaused;
  /** What is being watched now; null: nothing. */
  const watched = riding ? `ride ${rideId}` : null;
  const [known, setKnown] = useState({ watched, track: UNKNOWN_MOTION });
  /** The last look at the phone, whatever it said, and the distance of the ride at that time. */
  const looked = useRef({ ms: 0, distanceM: 0 });
  /** The distance before the last break in looking. */
  const [beforeBreakM, setBeforeBreakM] = useState<number | null>(null);
  // During the render, not after it: what was known of another ride is never shown for this one.
  if (known.watched !== watched) setKnown({ watched, track: UNKNOWN_MOTION });

  const look = useCallback(() => {
    // At once: after a return from the background the answer of the phone is still to come.
    const askedMs = monotonicNowMs();
    // The looks come every 2 s: a longer time without one is a break of ours, not a silence of the phone.
    // A way recorded meanwhile is a ride, so then the break proves nothing about standing.
    const distanceM = liveDistanceKm * 1000;
    const rode = distanceM - looked.current.distanceM >= STANDING_BELOW_M;
    const broke = askedMs - looked.current.ms > FRESH_MS;
    const forget = broke && !rode ? resumeMotion : expireMotion;
    if (broke) setBeforeBreakM(looked.current.distanceM);
    looked.current = { ms: askedMs, distanceM };
    setKnown((now) => {
      const track = forget(now.track, askedMs);
      return track === now.track ? now : { ...now, track };
    });
    Location.getLastKnownPositionAsync().then(
      (position) => {
        const atMs = monotonicNowMs();
        setKnown((now) =>
          now.watched === watched
            ? { watched, track: trackMotion(now.track, position, distanceM, atMs) }
            : now,
        );
      },
      () => undefined, // location is off: the silence alone ends what was known
    );
  }, [watched, liveDistanceKm]);
  const read = useCallback(() => {
    try {
      look();
    } catch {
      // In a timer nobody would catch it. Nothing known means `moving`.
      setKnown({ watched, track: UNKNOWN_MOTION });
    }
  }, [look, watched]);
  useWhileShown(riding && shown, READ_EVERY_MS, read);

  if (!riding) return { motion: 'none', rideId };
  // The screen may learn the way of a break only after the first look: its timer stood still too. So
  // until 8 s of new readings stand for themselves, the distance is compared with the one before it.
  const { readings } = known.track;
  const unproven = readings.length === 0 || readings.at(-1)!.atMs - readings[0]!.atMs < STANDING_FOR_MS;
  const rodeInBreak = unproven && beforeBreakM !== null && liveDistanceKm * 1000 - beforeBreakM >= STANDING_BELOW_M;
  const standing = known.watched === watched && known.track.standing && !rodeInBreak;
  return { motion: standing ? 'standing' : 'moving', rideId };
}
