import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { unguarded, type Guard } from '../../../ride/guard';

/** The recorded time is in whole seconds and comes every 2 s: within this it is the same time. */
const SAME_S = 1.5;
/** Ahead by less than this: wait for the recorded time instead of going back. */
const WAIT_S = 3;

type Own = {
  /** Seconds at the moment `at` of the phone's monotonic clock. */
  base: number;
  at: number;
  running: boolean;
  /** Wall clock minus monotonic clock; changes when somebody sets the phone clock. */
  wall: number;
  /** Seconds the recorded time got from such a change. */
  shift: number;
  /** The app was not in the background since `wall` was read (the phone may sleep there). */
  watched: boolean;
};

const wallOffset = () => Date.now() - performance.now();
const valueOf = (own: Own) =>
  own.running ? own.base + Math.max(0, performance.now() - own.at) / 1000 : own.base;

/**
 * Whole seconds of the ride for the screen, counted here every second (#499). The recorded
 * time (`elapsedS`) stays the truth: it corrects the count when they differ, e.g. after a
 * return from the background. Only display; recording reads nothing from it.
 * `guard` catches a failure in the timer and the listener, which React does not see.
 */
export function useRideSeconds(elapsedS: number, running: boolean, visible: boolean, guard: Guard = unguarded): number {
  const [shown, setShown] = useState(Math.floor(elapsedS));
  const [inFront, setInFront] = useState(AppState.currentState !== 'background');
  const ownRef = useRef<Own | null>(null);
  const show = useCallback(() => {
    const now = ownRef.current ? valueOf(ownRef.current) : 0;
    setShown(Math.floor(now));
    return now;
  }, []);

  useEffect(() => {
    const own = (ownRef.current ??= {
      base: elapsedS,
      at: performance.now(),
      running,
      wall: wallOffset(),
      shift: 0,
      watched: AppState.currentState !== 'background',
    });
    const now = valueOf(own);
    const wall = wallOffset();
    const moved = (wall - own.wall) / 1000;
    // A pause measures itself with the same clock, so a change during it cancels out.
    const clockChanged = own.running && own.watched && Math.abs(moved) > SAME_S;
    if (clockChanged) own.shift += moved;
    own.wall = wall;

    // With the clock set back before the start, the recorded time stands at 0.
    const known = !clockChanged && (own.shift === 0 || elapsedS > 0);
    const ahead = known ? now - (elapsedS - own.shift) : 0;
    own.base = now;
    own.at = performance.now();
    if (ahead >= WAIT_S || ahead <= (running ? -SAME_S : 0)) {
      own.base = now - ahead;
    } else if (running && ahead >= SAME_S) {
      own.base = Math.floor(now);
      own.at += (ahead - 1) * 1000;
    }
    own.running = running;
    show();
  }, [elapsedS, running, show]);

  useEffect(() => {
    const change = AppState.addEventListener(
      'change',
      guard((state) => {
        const front = state !== 'background';
        const own = ownRef.current;
        if (own) {
          own.watched = front;
          own.wall = wallOffset();
        }
        setInFront(front);
      }),
    );
    return () => change.remove();
  }, [guard]);

  const ticking = running && visible && inFront;
  useEffect(() => {
    if (!ticking) return undefined;
    let timer: ReturnType<typeof setTimeout>;
    const tick = guard(() => {
      timer = setTimeout(tick, Math.ceil((1 - (show() % 1)) * 1000));
    });
    tick();
    return () => clearTimeout(timer);
  }, [ticking, show, guard]);

  return shown;
}
