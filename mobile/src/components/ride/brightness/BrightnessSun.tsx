import React from 'react';
import { Animated, Image, StyleSheet, View, type ViewProps } from 'react-native';
import { RIDE_SUN_ICON } from '../../../presentation/alpine/icons';
import { alpineGradient, alpineShadow } from '../../../presentation/alpine/styleHelpers';
import { ALPINE_BRIGHTNESS } from '../../../theme/alpineIvoryParts';
import { SUN } from './beltGeometry';

type Props = ViewProps & {
  night: boolean;
  dimmed: boolean;
  /** 0 to 1 while the finger holds: the ring around the sun. */
  progress?: Animated.Value;
  hint: string;
};

/** One half of the ring turns out from behind the clipped half of the circle. */
const RingHalf: React.FC<{ side: 'left' | 'right'; color: string; progress: Animated.Value }> = ({
  side,
  color,
  progress,
}) => {
  const right = side === 'right';
  const rotate = progress.interpolate({
    inputRange: right ? [0, 0.5] : [0.5, 1],
    outputRange: ['0deg', '180deg'],
    extrapolate: 'clamp',
  });
  return (
    <View style={[styles.clip, right ? styles.clipRight : null]}>
      <Animated.View style={[styles.turning, right ? styles.turningRight : null, { transform: [{ rotate }] }]}>
        <View style={[styles.half, right ? null : styles.halfRight, { backgroundColor: color }]} />
      </Animated.View>
    </View>
  );
};

/** The round sun button. A plain view: holding and dragging are one gesture, also over the belt. */
export const BrightnessSun: React.FC<Props> = ({ night, dimmed, progress, hint, ...view }) => {
  const colors = ALPINE_BRIGHTNESS[night ? 'night' : 'day'];
  return (
    <View
      testID="ride-brightness-button"
      collapsable={false}
      accessibilityHint={hint}
      style={[styles.button, dimmed ? styles.dimmed : null]}
      {...view}
    >
      {progress ? (
        <View testID="ride-brightness-ring" pointerEvents="none" style={[styles.ring, { backgroundColor: colors.rail }]}>
          <RingHalf side="right" color={colors.ink} progress={progress} />
          <RingHalf side="left" color={colors.ink} progress={progress} />
        </View>
      ) : null}
      {/* The touch is measured from the button itself, not from what is drawn in it. */}
      <View
        pointerEvents="none"
        style={[
          styles.face,
          progress ? styles.faceHeld : null,
          { backgroundColor: colors.face[0], borderColor: progress ? colors.mark : colors.edge },
          alpineGradient({ colors: colors.face }),
          alpineShadow([{ x: 0, y: 3, blur: 4, color: '#0004' }]),
        ]}
      >
        <Image
          accessible={false}
          importantForAccessibility="no"
          source={RIDE_SUN_ICON}
          style={[styles.icon, { tintColor: colors.ink }]}
        />
      </View>
    </View>
  );
};

const HALF = SUN / 2;
const styles = StyleSheet.create({
  button: { width: SUN, height: SUN },
  dimmed: { opacity: 0.45 },
  ring: { position: 'absolute', width: SUN, height: SUN, borderRadius: HALF, overflow: 'hidden' },
  clip: { position: 'absolute', top: 0, left: 0, width: HALF, height: SUN, overflow: 'hidden' },
  clipRight: { left: HALF },
  turning: { position: 'absolute', top: 0, left: 0, width: SUN, height: SUN },
  turningRight: { left: -HALF },
  half: { position: 'absolute', left: 0, width: HALF, height: SUN },
  halfRight: { left: HALF },
  face: { width: SUN, height: SUN, borderRadius: HALF, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  faceHeld: { width: SUN - 8, height: SUN - 8, margin: 4 },
  icon: { width: 30, height: 30 },
});
