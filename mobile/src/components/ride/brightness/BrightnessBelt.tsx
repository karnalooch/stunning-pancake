import React from 'react';
import { Animated, Image, Pressable, StyleSheet, Text, View, type ViewProps } from 'react-native';
import { RIDE_SUN_ICON } from '../../../presentation/alpine/icons';
import { alpineGradient, alpineShadow } from '../../../presentation/alpine/styleHelpers';
import { ALPINE_FONT_FAMILY } from '../../../theme/alpineIvory';
import { ALPINE_BRIGHTNESS } from '../../../theme/alpineIvoryParts';
import { BELT_HEIGHT, KNOB, SUN, TRACK_HEIGHT } from './beltGeometry';

/** Words in the belt grow less than the text of the phone: the belt is as wide as the sun. */
const MAX_TEXT_SCALE = 1.25;

interface Props {
  night: boolean;
  height: Animated.AnimatedInterpolation<number>;
  /**
   * 0 to 1; null on "Auto" when the phone does not tell how bright it is: then no percent is shown
   * and the knob is only an outline, at the start level.
   */
  level: number | null;
  knobUp: number;
  auto: boolean;
  labels: { auto: string; close: string };
  /** Given with a screen reader, which closes the belt itself. */
  onClose?: () => void;
  onAuto: () => void;
  onTouch: () => void;
  onTouchDone: () => void;
  /** Responder and accessibility props of the track. */
  track: ViewProps;
}

export const BrightnessBelt: React.FC<Props> = ({
  night,
  height,
  level,
  knobUp,
  auto,
  labels,
  onClose,
  onAuto,
  onTouch,
  onTouchDone,
  track,
}) => {
  const colors = ALPINE_BRIGHTNESS[night ? 'night' : 'day'];
  const sun = (
    <Image
      accessible={false}
      importantForAccessibility="no"
      source={RIDE_SUN_ICON}
      style={[styles.icon, { tintColor: colors.ink }]}
    />
  );
  return (
    <Animated.View
      style={[
        styles.face,
        { height, backgroundColor: colors.face[0], borderColor: colors.mark },
        alpineGradient({ colors: colors.face }),
        alpineShadow([{ x: 0, y: 8, blur: 22, color: '#0007' }]),
      ]}
      onStartShouldSetResponder={() => true}
      onResponderGrant={onTouch}
      onResponderRelease={onTouchDone}
      onResponderTerminate={onTouchDone}
    >
      {/* Its own full height, anchored at the bottom: it comes into sight as the face grows. */}
      <View style={styles.content} pointerEvents="box-none">
        <Pressable
          testID="ride-brightness-auto"
          accessibilityRole="button"
          accessibilityLabel={labels.auto}
          accessibilityState={{ selected: auto }}
          onPressIn={onTouch}
          onPressOut={onTouchDone}
          onPress={onAuto}
          style={[
            styles.auto,
            { borderColor: auto ? colors.mark : colors.rail },
            auto ? { backgroundColor: colors.mark } : null,
          ]}
        >
          <Text
            maxFontSizeMultiplier={MAX_TEXT_SCALE}
            style={[styles.autoText, { color: auto ? colors.markInk : colors.ink }]}
          >
            {labels.auto}
          </Text>
        </Pressable>
        <Text
          testID="ride-brightness-value"
          maxFontSizeMultiplier={MAX_TEXT_SCALE}
          style={[styles.value, { color: colors.ink }]}
        >
          {level == null ? ' ' : `${Math.round(level * 100)}%`}
        </Text>
        <View testID="ride-brightness-track" collapsable={false} style={styles.track} {...track}>
          <View pointerEvents="none" style={[styles.rail, { backgroundColor: colors.rail }]}>
            {level == null ? null : (
              <View style={[styles.fill, { height: knobUp + KNOB / 2, backgroundColor: colors.mark }]} />
            )}
          </View>
          <View
            testID="ride-brightness-knob"
            pointerEvents="none"
            style={[
              styles.knob,
              { bottom: knobUp, borderColor: colors.knobEdge },
              level == null ? null : { backgroundColor: colors.knob[0] },
              level == null ? null : alpineGradient({ colors: colors.knob }),
            ]}
          />
        </View>
        {onClose ? (
          <Pressable
            testID="ride-brightness-close"
            accessibilityRole="button"
            accessibilityLabel={labels.close}
            onPress={onClose}
            style={styles.foot}
          >
            {sun}
          </Pressable>
        ) : (
          <View style={styles.foot}>{sun}</View>
        )}
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  face: { width: SUN, borderRadius: SUN / 2, borderWidth: 2, overflow: 'hidden' },
  content: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: BELT_HEIGHT - 4,
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 4,
  },
  auto: {
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  autoText: { fontFamily: ALPINE_FONT_FAMILY.bold, fontSize: 16 },
  value: { fontFamily: ALPINE_FONT_FAMILY.bold, fontSize: 18 },
  track: { width: KNOB, height: TRACK_HEIGHT },
  rail: { ...StyleSheet.absoluteFillObject, borderRadius: KNOB / 2, overflow: 'hidden', justifyContent: 'flex-end' },
  fill: { alignSelf: 'stretch' },
  knob: { position: 'absolute', left: 0, width: KNOB, height: KNOB, borderRadius: KNOB / 2, borderWidth: 3 },
  foot: { width: 60, height: 60, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 30, height: 30 },
});
