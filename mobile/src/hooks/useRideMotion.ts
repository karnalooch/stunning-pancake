import { useCallback, useState } from 'react';
import * as Location from 'expo-location';
import type { RideController } from '../features/ride/controller/RideController';
import { expireMotion, trackMotion, UNKNOWN_MOTION, type RideMotion } from '../ride/rideMotion';
import { monotonicNowMs } from '../services/monotonicClock';
import { useWhileShown } from './useWhileShown';

const READ_EVERY_MS = 2_000;

type Ride = Pick<RideController, 'isRecording' | 'ridePaused' | 'rideId' | 'liveDistanceKm'>;

/**
 * Whether the ride stands or moves, for the ride screen (#719).
 *
 * Reads the position the phone already knows, as useGpsQuality does: it switches nothing on and
 * recording knows nothing of it. Both values come from the same render, so whoever sees `moving`
 * also has the number of that ride. Every start, resume and other ride begins with nothing known.
 */
export function useRideMotion(ride: Ride, shown: boolean): { motion: RideMotion; rideId: string | null } {
  const { rideId, liveDistanceKm } = ride;
  const riding = ride.isRecording && !ride.ridePaused;
  /** What is being watched now; null: nothing. */
  const watched = riding && shown ? `ride ${rideId}` : null;
  const [known, setKnown] = useState({ watched, track: UNKNOWN_MOTION });
  // During the render, not after it: what was known of another ride is never shown for this one.
  if (known.watched !== watched) setKnown({ watched, track: UNKNOWN_MOTION });

  const look = useCallback(() => {
    // At once: after a return from the background the answer of the phone is still to come.
    const askedMs = monotonicNowMs();
    setKnown((now) => {
      const track = expireMotion(now.track, askedMs);
      return track === now.track ? now : { ...now, track };
    });
    Location.getLastKnownPositionAsync().then(
      (position) => {
        const atMs = monotonicNowMs();
        setKnown((now) =>
          now.watched === watched
            ? { watched, track: trackMotion(now.track, position, liveDistanceKm * 1000, atMs) }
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
  useWhileShown(watched !== null, READ_EVERY_MS, read);

  if (!riding) return { motion: 'none', rideId };
  const standing = known.watched === watched && known.track.standing;
  return { motion: standing ? 'standing' : 'moving', rideId };
}
