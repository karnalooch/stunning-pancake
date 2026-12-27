/**
 * Where the rider is against the route, while the ride screen exists (#933, A0-2). Position and
 * accuracy come from one reading of what the phone already knows; nothing is switched on and
 * nothing of the recording is touched. Positions count only while the app is in front.
 *
 * A failure here ends the guidance alone: it is not passed on.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import * as Location from 'expo-location';
import { guideStep, initialGuideState, resetContinuity, type GuideEvent, type GuideState, type PreparedRoute } from '../ride/routeGuide';
import { errorName } from '../services/appError';
import { useWhileShown } from './useWhileShown';

const READ_EVERY_MS = 2_000;

/** The first position read from now on may be an old one, whatever was read before. */
const fresh = (state: GuideState): GuideState => ({ ...resetContinuity(state), last: null });

export function useRouteGuide(
  route: PreparedRoute,
  running: boolean,
  onEvent: (event: NonNullable<GuideEvent>, state: GuideState) => void,
): { state: GuideState; failed: boolean } {
  const kept = useRef(initialGuideState());
  /** A reading asked for before a pause or a time away says nothing after it. */
  const round = useRef(0);
  const [state, setState] = useState(initialGuideState);
  const [failed, setFailed] = useState(false);
  const tell = useRef(onEvent);
  useEffect(() => {
    tell.current = onEvent;
  }, [onEvent]);

  // Declared before the reading below, so it has run by the first read.
  useEffect(() => {
    round.current += 1;
    kept.current = fresh(kept.current);
    const away = AppState.addEventListener('change', (next) => {
      if (next === 'active') return;
      round.current += 1;
      kept.current = fresh(kept.current);
    });
    return () => away.remove();
  }, [running]);

  const read = useCallback(() => {
    if (AppState.currentState !== 'active') return;
    const asked = round.current;
    const take = (position: Location.LocationObject | null) => {
      if (!position || asked !== round.current || AppState.currentState !== 'active') return;
      const { latitude, longitude, accuracy } = position.coords;
      const step = guideStep(route, kept.current, { lat: latitude, lon: longitude, accuracyM: accuracy });
      if (step.state === kept.current) return;
      kept.current = step.state;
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
  }, [route]);
  useWhileShown(running && !failed, READ_EVERY_MS, read);

  return { state, failed };
}
