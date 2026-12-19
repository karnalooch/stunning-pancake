import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { useI18n } from '../../../i18n/useI18n';
import { AlpineButton } from '../../../presentation/alpine/AlpineButton';
import { ALPINE_DAY, ALPINE_FONT_FAMILY, ALPINE_NIGHT_RIDE } from '../../../theme/alpineIvory';
import { ALPINE_NOTICE } from '../../../theme/alpineIvoryParts';
import { HapticService } from '../../../services/HapticService';
import { SoundService } from '../../../services/SoundService';

export type RideAction = 'stop' | 'pause' | 'resume';

/**
 * ALPINE IVORY ride actions (424 PR-09): Pause / Resume / End.
 *
 * Behaviour is carried over 1:1 from `RideActionBar`: stopping requires holding
 * the end button for 900 ms (decision P5 = A), releasing early cancels, the
 * timer is cleared on unmount, same haptics and sounds, same testIDs and the
 * same props. Only the look differs: how to end a ride is always written under
 * the buttons, in one place that also says that the ride is being ended or that
 * the last action failed. Used by `RideAlpine`.
 */
interface AlpineRideActionsProps {
  isPaused: boolean;
  /** The ride is being ended: nothing can be pressed until the result. */
  stopping?: boolean;
  /** The last action failed; the ride is as it was before it. */
  failed?: RideAction | null;
  onPause?: () => void;
  onResume?: () => void;
  onStop: () => void;
  pauseTestID?: string;
  resumeTestID?: string;
  stopTestID?: string;
  /** Night RIDE palette. */
  night?: boolean;
}

export const STOP_HOLD_MS = 900;
/** How long the "hold longer" hint stays visible. */
export const HOLD_HINT_MS = 5000;
const END_ACTION = 'endRide';

export const AlpineRideActions: React.FC<AlpineRideActionsProps> = ({
  isPaused,
  stopping = false,
  failed = null,
  onPause,
  onResume,
  onStop,
  pauseTestID = 'ride-pause-button',
  resumeTestID = 'ride-resume-button',
  stopTestID = 'ride-stop-button',
  night = false,
}) => {
  const { t } = useI18n();
  const stopTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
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
    AccessibilityInfo.announceForAccessibility?.(t.ride.actions.alpineHoldHint);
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

  /** Finger lifted before the hold completed: cancel and tell the rider what to do. */
  const releaseStop = () => {
    const wasPending = stopTimer.current !== null;
    clearStopTimer();
    if (wasPending) showHoldHint();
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
    void SoundService.play('ui_confirm');
    HapticService.trigger('error');
    onStop();
  };

  const startStopHold = () => {
    clearStopTimer();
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
    stopTimer.current = setTimeout(() => {
      stopTimer.current = null;
      setStopArmed(false);
      gestureStopped.current = true;
      stopNow();
    }, STOP_HOLD_MS);
  };

  const ink = night ? ALPINE_NIGHT_RIDE.ink : ALPINE_DAY.ink;
  const failedText: Record<RideAction, string> = {
    stop: t.ride.actions.alpineEndFailed,
    pause: t.ride.actions.alpinePauseFailed,
    resume: t.ride.actions.alpineResumeFailed,
  };
  return (
    <View style={styles.row}>
      {isPaused ? (
        <AlpineButton
          tone="ride"
          night={night}
          style={styles.item}
          busy={stopping}
          label={t.ride.actions.alpineResume}
          testID={resumeTestID}
          onPress={() => {
            HapticService.trigger('button_press');
            void SoundService.play('ui_confirm');
            onResume?.();
          }}
        />
      ) : (
        <AlpineButton
          tone="ride"
          night={night}
          style={styles.item}
          busy={stopping}
          label={t.ride.actions.alpinePause}
          testID={pauseTestID}
          onPress={() => {
            HapticService.trigger('button_press');
            void SoundService.play('ui_click');
            onPause?.();
          }}
        />
      )}
      <AlpineButton
        tone="rideEnd"
        night={night}
        style={styles.item}
        busy={stopping}
        label={t.ride.actions.alpineEnd}
        progress={stopArmed ? holdProgress : undefined}
        accessibilityLabel={t.ride.actions.alpineEndAction}
        accessibilityHint={screenReader ? t.ride.actions.alpineEndReaderHint : t.ride.actions.alpineEndHint}
        testID={stopTestID}
        onPressIn={startStopHold}
        onPressOut={releaseStop}
        onPress={
          screenReader
            ? () => {
                if (gestureStopped.current) {
                  gestureStopped.current = false;
                  return;
                }
                stopNow();
              }
            : undefined
        }
        accessibilityActions={[{ name: END_ACTION, label: t.ride.actions.alpineEndAction }]}
        onAccessibilityAction={(event) => {
          // Unlike a press, this action also reaches a blocked button.
          if (event.nativeEvent.actionName === END_ACTION && !stopping) stopNow();
        }}
      />
      {stopping || (failed && !holdHint) ? (
        <Text
          key={stopping ? 'ending' : failed}
          testID={stopping ? 'ride-ending' : `ride-${failed}-failed`}
          accessibilityRole={stopping ? undefined : 'alert'}
          accessibilityLiveRegion={stopping ? 'none' : 'assertive'}
          allowFontScaling
          style={[styles.hint, styles.strong, { color: ink, borderLeftColor: ink }]}
        >
          {stopping || !failed ? t.ride.actions.alpineEnding : failedText[failed]}
        </Text>
      ) : (
        // The button itself tells a screen reader how to end the ride.
        <Text
          testID={holdHint ? 'ride-stop-hold-hint' : 'ride-stop-hint'}
          accessible={false}
          importantForAccessibility="no"
          allowFontScaling
          style={[
            styles.hint,
            holdHint ? styles.strong : null,
            { color: ink, borderLeftColor: holdHint ? ink : 'transparent' },
          ]}
        >
          {t.ride.actions.alpineEndHint}
        </Text>
      )}
    </View>
  );
};

/** `.ride-actions`: auto-fit columns of min 7rem (112), gap .55rem (8.8), padding .5rem 0. */
const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8.8,
    paddingVertical: 8,
  },
  item: {
    width: 'auto',
    flexGrow: 1,
    flexBasis: 112,
    // Room for the whole word at 200 % text on a 360 px screen.
    paddingHorizontal: 12,
  },
  strong: { fontFamily: ALPINE_FONT_FAMILY.bold },
  hint: {
    flexBasis: '100%',
    fontFamily: ALPINE_FONT_FAMILY.regular,
    fontSize: 16,
    lineHeight: 16 * 1.35,
    borderLeftWidth: ALPINE_NOTICE.borderLeftWidth,
    paddingHorizontal: ALPINE_NOTICE.padding,
  },
});
