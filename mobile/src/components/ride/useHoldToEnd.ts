import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, type AccessibilityActionEvent, type GestureResponderEvent } from 'react-native';
import { HapticService } from '../../services/HapticService';

export const STOP_HOLD_MS = 900;
/** How long the "hold longer" hint stays visible. */
export const HOLD_HINT_MS = 5000;
/** The timer is this late: JS was busy, and the release of the finger may be waiting behind it. */
const LATE_MS = 100;
/** Then so long for it to come first. */
const LET_RELEASE_IN_MS = 50;
const END_ACTION = 'endRide';

/** When the phone felt the touch, by its own clock that nobody sets; undefined: it does not say. */
function touchedAt(event?: GestureResponderEvent): number | undefined {
  const ms = Number(event?.nativeEvent?.timestamp);
  return ms > 0 ? ms : undefined;
}

interface HoldToEnd {
  onEnd: () => void;
  /** The ride is being ended: an accessibility action also reaches a blocked button. */
  blocked: boolean;
  /** Read aloud when the finger was lifted too early. */
  holdText: string;
  actionLabel: string;
}

/**
 * How a ride is ended, the same on the ride screen and after a crash: the button is held
 * for 900 ms, releasing early cancels and says what to do. With a screen reader a
 * deliberate activation or the "End ride" action does it. Uses React Native only.
 *
 * How long the finger was down is told by the times of the touch (#973): a busy JS gets the press and
 * the release late, also both at once, and its timer would then take a long hold for a tap.
 */
export function useHoldToEnd({ onEnd, blocked, holdText, actionLabel }: HoldToEnd) {
  const stopTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressedAt = useRef<number | undefined>(undefined);
  const [stopArmed, setStopArmed] = useState(false);
  const [holdProgress] = useState(() => new Animated.Value(0));
  const [holdHint, setHoldHint] = useState(false);
  const [screenReader, setScreenReader] = useState(false);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /**
   * True while a touch gesture that already ended the ride is still being
   * released. Pressable calls onPress right after onPressOut, so that onPress
   * belongs to the gesture that stopped the ride and must not stop it again
   * (screen reader on, finger held past 900 ms). It is per gesture, not a time
   * window: a NEW press, or a new accessibility activation, can stop again
   * (for example after a failed stop).
   */
  const gestureStopped = useRef(false);
  const gestureTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (stopTimer.current) clearTimeout(stopTimer.current);
      if (hintTimer.current) clearTimeout(hintTimer.current);
      if (gestureTimer.current) clearTimeout(gestureTimer.current);
    },
    [],
  );

  // Screen reader users cannot hold a finger on the button: for them a deliberate
  // activation (double tap) or the "End ride" custom action finishes the ride.
  useEffect(() => {
    let active = true;
    void Promise.resolve(AccessibilityInfo.isScreenReaderEnabled?.())
      .then((enabled) => {
        if (active) setScreenReader(Boolean(enabled));
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('screenReaderChanged', (enabled: boolean) =>
      setScreenReader(Boolean(enabled)),
    );
    return () => {
      active = false;
      sub?.remove?.();
    };
  }, []);

  const showHoldHint = () => {
    setHoldHint(true);
    if (hintTimer.current) clearTimeout(hintTimer.current);
    hintTimer.current = setTimeout(() => {
      hintTimer.current = null;
      setHoldHint(false);
    }, HOLD_HINT_MS);
    AccessibilityInfo.announceForAccessibility?.(holdText);
  };

  const hideHoldHint = () => {
    if (hintTimer.current) {
      clearTimeout(hintTimer.current);
      hintTimer.current = null;
    }
    setHoldHint(false);
  };

  const clearStopTimer = () => {
    holdProgress.stopAnimation();
    holdProgress.setValue(0);
    if (stopTimer.current) {
      clearTimeout(stopTimer.current);
      stopTimer.current = null;
    }
    setStopArmed(false);
  };

  /** The finger was down for long enough. */
  const endByHold = () => {
    gestureStopped.current = true;
    stopNow();
  };

  /** Finger lifted before the timer: held long enough all the same, or cancel and say what to do. */
  const releaseStop = (event?: GestureResponderEvent) => {
    const wasPending = stopTimer.current !== null;
    const releasedAt = touchedAt(event);
    const heldMs = releasedAt !== undefined && pressedAt.current !== undefined ? releasedAt - pressedAt.current : 0;
    clearStopTimer();
    if (wasPending && heldMs >= STOP_HOLD_MS) endByHold();
    else if (wasPending) showHoldHint();
    if (gestureStopped.current) {
      // onPress of this same release runs synchronously after onPressOut; clear afterwards.
      if (gestureTimer.current) clearTimeout(gestureTimer.current);
      gestureTimer.current = setTimeout(() => {
        gestureTimer.current = null;
        gestureStopped.current = false;
      }, 0);
    }
  };

  const stopNow = () => {
    clearStopTimer();
    hideHoldHint();
    HapticService.trigger('ride_end');
    onEnd();
  };

  const startStopHold = (event?: GestureResponderEvent) => {
    clearStopTimer();
    pressedAt.current = touchedAt(event);
    hideHoldHint();
    setStopArmed(true);
    Animated.timing(holdProgress, {
      toValue: 1,
      duration: STOP_HOLD_MS,
      easing: Easing.linear,
      useNativeDriver: false, // width
    }).start();
    HapticService.trigger('button_press');
    gestureStopped.current = false;
    if (gestureTimer.current) {
      clearTimeout(gestureTimer.current);
      gestureTimer.current = null;
    }
    const dueMs = performance.now() + STOP_HOLD_MS;
    stopTimer.current = setTimeout(() => {
      if (performance.now() - dueMs <= LATE_MS) endByHold();
      else stopTimer.current = setTimeout(endByHold, LET_RELEASE_IN_MS);
    }, STOP_HOLD_MS);
  };

  return {
    screenReader,
    holdHint,
    /** How far the hold has got; undefined when nothing is held. */
    progress: stopArmed ? holdProgress : undefined,
    press: {
      onPressIn: startStopHold,
      onPressOut: releaseStop,
      onPress: screenReader
        ? () => {
            if (gestureStopped.current) {
              gestureStopped.current = false;
              return;
            }
            stopNow();
          }
        : undefined,
      accessibilityActions: [{ name: END_ACTION, label: actionLabel }],
      onAccessibilityAction: (event: AccessibilityActionEvent) => {
        // Unlike a press, this action also reaches a blocked button.
        if (event.nativeEvent.actionName === END_ACTION && !blocked) stopNow();
      },
    },
  };
}
