import React from 'react';
import { StyleSheet, Text, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import { useI18n } from '../../../i18n/useI18n';
import { AlpineButton } from '../../../presentation/alpine/AlpineButton';
import { alpineColumnWidth } from '../../../presentation/alpine/styleHelpers';
import { ALPINE_DAY, ALPINE_FONT_FAMILY, ALPINE_NIGHT_RIDE } from '../../../theme/alpineIvory';
import { ALPINE_NOTICE } from '../../../theme/alpineIvoryParts';
import { SUN } from '../brightness/beltGeometry';
import { useHoldToEnd } from '../useHoldToEnd';

export type RideAction = 'stop' | 'pause' | 'resume';

/** The longest word of the two buttons at 100 % text, and their padding and border. */
const WORD_WIDTH = 70;
const WORD_SPACE = 12;

/**
 * ALPINE IVORY ride actions (424 PR-09): Pause / Resume / End.
 *
 * Behaviour is carried over 1:1 from `RideActionBar`: stopping requires holding
 * the end button for 900 ms (decision P5 = A), releasing early cancels, the
 * timer is cleared on unmount, same haptics and sounds, same testIDs and the
 * same props (see `useHoldToEnd`). Only the look differs: how to end a ride is always written under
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
  /** The sun button, left of the actions. Without it the row is as it was. */
  sun?: React.ReactNode;
  onRowLayout?: (event: LayoutChangeEvent) => void;
  /** A finger came down on one of the two actions. */
  onActionTouch?: () => void;
}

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
  sun,
  onRowLayout,
  onActionTouch,
}) => {
  const { t } = useI18n();
  const { width, fontScale = 1 } = useWindowDimensions();
  // Next to the sun a word that does not fit puts the buttons one above the other.
  const beside = (alpineColumnWidth(width) * (1 - 2 * 0.045) - SUN - styles.withSun.columnGap - styles.pair.gap) / 2;
  const stacked = sun != null && WORD_WIDTH * fontScale + WORD_SPACE > beside;
  const item = sun == null ? styles.item : [styles.sunItem, stacked ? styles.stackedItem : null];
  const { press, progress, holdHint, screenReader } = useHoldToEnd({
    onEnd: onStop,
    blocked: stopping,
    holdText: t.ride.actions.alpineHoldHint,
    actionLabel: t.ride.actions.alpineEndAction,
  });

  const ink = night ? ALPINE_NIGHT_RIDE.ink : ALPINE_DAY.ink;
  const failedText: Record<RideAction, string> = {
    stop: t.ride.actions.alpineEndFailed,
    pause: t.ride.actions.alpinePauseFailed,
    resume: t.ride.actions.alpineResumeFailed,
  };
  const buttons = (
    <>
      {isPaused ? (
        <AlpineButton
          tone="ride"
          night={night}
          style={item}
          busy={stopping}
          label={t.ride.actions.alpineResume}
          testID={resumeTestID}
          onPress={() => onResume?.()}
        />
      ) : (
        <AlpineButton
          tone="ride"
          night={night}
          style={item}
          busy={stopping}
          label={t.ride.actions.alpinePause}
          testID={pauseTestID}
          onPress={() => onPause?.()}
        />
      )}
      <AlpineButton
        tone="rideEnd"
        night={night}
        style={item}
        busy={stopping}
        label={t.ride.actions.alpineEnd}
        progress={progress}
        accessibilityLabel={t.ride.actions.alpineEndAction}
        accessibilityHint={screenReader ? t.ride.actions.alpineEndReaderHint : t.ride.actions.alpineEndHint}
        testID={stopTestID}
        {...press}
      />
    </>
  );
  return (
    <View style={[styles.row, sun == null ? null : styles.withSun]} onLayout={onRowLayout}>
      {sun == null ? (
        buttons
      ) : (
        <>
          {sun}
          <View style={[styles.pair, stacked ? styles.stacked : null]} onTouchStart={onActionTouch}>
            {buttons}
          </View>
        </>
      )}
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
  withSun: { columnGap: 16, alignItems: 'flex-end' },
  pair: { flex: 1, minWidth: 0, flexDirection: 'row', gap: 8.8 },
  stacked: { flexDirection: 'column' },
  sunItem: { width: 'auto', flex: 1, minWidth: 0, minHeight: SUN, paddingHorizontal: 4 },
  stackedItem: { flex: 0, minHeight: 56 },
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
