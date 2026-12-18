import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useI18n } from '../../../i18n/useI18n';
import { AlpineButton } from '../../../presentation/alpine/AlpineButton';
import { HapticService } from '../../../services/HapticService';
import { SoundService } from '../../../services/SoundService';

/**
 * ALPINE IVORY ride actions (424 PR-09): Pause / Resume / End.
 *
 * Behaviour is carried over 1:1 from `RideActionBar`: stopping requires holding
 * the end button for 900 ms (decision P5 = A), releasing early cancels, the
 * timer is cleared on unmount, same haptics and sounds, same testIDs and the
 * same props. Only the look differs. NOT WIRED yet (PR-10).
 */
interface AlpineRideActionsProps {
  isPaused: boolean;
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

export const AlpineRideActions: React.FC<AlpineRideActionsProps> = ({
  isPaused,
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

  useEffect(
    () => () => {
      if (stopTimer.current) clearTimeout(stopTimer.current);
    },
    [],
  );

  const clearStopTimer = () => {
    if (stopTimer.current) {
      clearTimeout(stopTimer.current);
      stopTimer.current = null;
    }
    setStopArmed(false);
  };

  const startStopHold = () => {
    clearStopTimer();
    setStopArmed(true);
    HapticService.trigger('button_press');
    stopTimer.current = setTimeout(() => {
      stopTimer.current = null;
      setStopArmed(false);
      void SoundService.play('ui_confirm');
      HapticService.trigger('error');
      onStop();
    }, STOP_HOLD_MS);
  };

  return (
    <View style={styles.row}>
      {isPaused ? (
        <AlpineButton
          tone="ride"
          night={night}
          style={styles.item}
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
        style={[styles.item, stopArmed ? styles.armed : null]}
        label={t.ride.actions.alpineEnd}
        displayLabel={stopArmed ? '…' : undefined}
        accessibilityLabel={t.ride.actions.stopConfirm}
        accessibilityHint={t.ride.actions.stopConfirm}
        testID={stopTestID}
        onPressIn={startStopHold}
        onPressOut={clearStopTimer}
      />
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
  },
  armed: { opacity: 0.72 },
});
