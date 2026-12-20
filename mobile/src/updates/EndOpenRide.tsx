import React, { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useHoldToEnd } from '../components/ride/useHoldToEnd';
import { useI18n } from '../i18n/useI18n';
import { ALPINE_DAY, ALPINE_FONT_FAMILY } from '../theme/alpineIvory';
import { endLeftRide, useAppUpdate, watchRide } from './appUpdate';

/**
 * "End and save the ride" where the ride screen cannot be reached: after a crash and when
 * nobody is signed in. Such an open ride would also hold a fix back, even after a restart.
 * Plain React Native on purpose, like AppUpdateBar. Shows nothing about the ride: whoever
 * holds the phone may not be its owner. Without a ride there is nothing at all.
 */
export function EndOpenRide({ id, note, style }: {
  /** Beginning of the test ids inside. */
  id: string;
  /** Said above the button. */
  note?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { t } = useI18n();
  const canEnd = useAppUpdate((s) => s.canEndRide);
  const step = useAppUpdate((s) => s.endStep);
  // "Ended" is news only where the ride was still there.
  const [endedBefore] = useState(step === 'ended');
  const ending = step === 'ending';
  useEffect(() => void watchRide(), []);

  const copy = t.ride.actions;
  const hold = useHoldToEnd({
    onEnd: () => void endLeftRide(),
    blocked: ending,
    holdText: copy.alpineEndHint,
    actionLabel: t.appUpdate.endRide,
  });

  if (!canEnd && !ending && (step !== 'ended' || endedBefore)) return null;
  const showButton = canEnd || ending;
  return (
    <View testID={id} style={[styles.box, style]}>
      {showButton && note ? <Text style={styles.text}>{note}</Text> : null}
      {showButton ? (
        <Pressable
          testID={`${id}-button`}
          accessibilityRole="button"
          accessibilityLabel={t.appUpdate.endRide}
          accessibilityHint={hold.screenReader ? copy.alpineEndReaderHint : copy.alpineEndHint}
          accessibilityState={{ disabled: ending, busy: ending }}
          disabled={ending}
          {...hold.press}
          style={[styles.button, ending ? styles.busy : null]}
        >
          {hold.progress ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.progress,
                { width: hold.progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) },
              ]}
            />
          ) : null}
          <Text style={[styles.text, styles.strong, styles.label]}>{t.appUpdate.endRide}</Text>
        </Pressable>
      ) : null}
      {showButton && !ending && (step !== 'failed' || hold.holdHint) ? (
        // The button itself tells a screen reader how to end the ride.
        <Text
          testID={`${id}-hint`}
          accessible={false}
          importantForAccessibility="no"
          style={[styles.text, hold.holdHint ? styles.strong : null]}
        >
          {copy.alpineEndHint}
        </Text>
      ) : (
        <Text
          key={step}
          testID={`${id}-${step}`}
          accessibilityRole={step === 'failed' ? 'alert' : undefined}
          accessibilityLiveRegion={step === 'failed' ? 'assertive' : 'polite'}
          style={[styles.text, styles.strong]}
        >
          {step === 'failed' ? copy.alpineEndFailed : step === 'ended' ? t.appUpdate.rideEnded : copy.alpineEnding}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 4 },
  button: {
    minHeight: 56,
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderWidth: 2,
    borderColor: ALPINE_DAY.ink,
    borderRadius: 16,
    overflow: 'hidden',
  },
  busy: { opacity: 0.6 },
  progress: { position: 'absolute', left: 0, top: 0, bottom: 0, opacity: 0.28, backgroundColor: ALPINE_DAY.ink },
  text: { fontFamily: ALPINE_FONT_FAMILY.regular, fontSize: 16, lineHeight: 22, color: ALPINE_DAY.ink },
  strong: { fontFamily: ALPINE_FONT_FAMILY.bold },
  label: { textAlign: 'center' },
});
