/**
 * Where the rider is against the route, while the ride screen exists (#933, A0-2). Position and
 * accuracy come from one reading of what the phone already knows; nothing is switched on and
 * nothing of the recording is touched. Positions count only while the app is in front; behind a
 * dark screen services/routeGuideBehind.ts counts, and what either told is known to both.
 *
 * A failure here ends the guidance alone: it is not passed on.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import * as Location from 'expo-location';
import { freshProgress, guideProgress, keepGuideProgress } from '../ride/guideProgress';
import { guideStep, type GuideEvent, type GuideState, type PreparedRoute } from '../ride/routeGuide';
import { errorName } from '../services/appError';
import { useWhileShown } from './useWhileShown';

const READ_EVERY_MS = 2_000;

export function useRouteGuide(
  /** `guideKey` of the ride. */
  ride: string,
  route: PreparedRoute,
  running: boolean,
  onEvent: (event: NonNullable<GuideEvent>, state: GuideState) => void,
): { state: GuideState; failed: boolean } {
  /** A reading asked for before a pause or a time away says nothing after it. */
  const round = useRef(0);
  const [state, setState] = useState(() => guideProgress(ride));
  const [failed, setFailed] = useState(false);
  const tell = useRef(onEvent);
  useEffect(() => {
    tell.current = onEvent;
  }, [onEvent]);

  // Declared before the reading below, so it has run by the first read.
  useEffect(() => {
    round.current += 1;
    keepGuideProgress(ride, freshProgress(guideProgress(ride)));
    const change = AppState.addEventListener('change', (next) => {
      round.current += 1;
      const told = freshProgress(guideProgress(ride));
      keepGuideProgress(ride, told);
      // What was told behind the screen is seen at once.
      if (next === 'active') setState(told);
    });
    return () => {
      // An answer still on its way must not bring back what a sign-out has just forgotten.
      round.current += 1;
      change.remove();
    };
  }, [ride, running]);

  const read = useCallback(() => {
    if (AppState.currentState !== 'active') return;
    const asked = round.current;
    const take = (position: Location.LocationObject | null) => {
      if (!position || asked !== round.current || AppState.currentState !== 'active') return;
      const { latitude, longitude, accuracy } = position.coords;
      const before = guideProgress(ride);
      const step = guideStep(route, before, { lat: latitude, lon: longitude, accuracyM: accuracy });
      if (step.state === before) return;
      keepGuideProgress(ride, step.state);
      setState(step.state);
      if (step.event) tell.current(step.event, step.state);
    };
    const broken = (error: unknown) => {
      console.warn('[ROUTE] guidance off', errorName(error));
      setFailed(true);
    };
    try {
      Location.getLastKnownPositionAsync().then(
        (position) => {
          try {
            take(position);
          } catch (error) {
            broken(error);
          }
        },
        () => undefined, // location is off: the missing signal is reported anyway
      );
    } catch (error) {
      broken(error);
    }
  }, [ride, route]);
  useWhileShown(running && !failed, READ_EVERY_MS, read);

  return { state, failed };
}
