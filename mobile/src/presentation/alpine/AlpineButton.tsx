import React from 'react';
import {
  Animated,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {
  ALPINE_BUSY_OPACITY,
  ALPINE_DAY,
  ALPINE_DAY_COMPONENT,
  ALPINE_FONT_FAMILY,
  ALPINE_NIGHT_RIDE,
  ALPINE_RADIUS,
} from '../../theme/alpineIvory';
import { ALPINE_BUTTON, ALPINE_NIGHT_ACTION_SHADOW, ALPINE_PAD, ALPINE_RIDE_ACTION_DAY, ALPINE_START } from '../../theme/alpineIvoryParts';
import { getAlpineIcon, type AlpineIconName } from './icons';
import { alpineColumnWidth, alpineGradient, alpineShadow } from './styleHelpers';

/**
 * `primary` / `secondary`: buttons A and secondary (pill, 48 radius).
 * `start`: leads to a ride (Today, Start); the only olive one.
 * `ride` / `rideEnd`: RIDE actions (compact radius 16); `rideEnd` is the stop action.
 */
export type AlpineButtonTone = 'primary' | 'secondary' | 'start' | 'ride' | 'rideEnd';

export interface AlpineButtonProps
  extends Pick<
    PressableProps,
    'onPress'
    | 'onPressIn'
    | 'onPressOut'
    | 'testID'
    | 'accessibilityLabel'
    | 'accessibilityHint'
    | 'accessibilityActions'
    | 'onAccessibilityAction'
  > {
  label: string;
  tone?: AlpineButtonTone;
  /** Night RIDE colours (only meaningful for `ride` / `rideEnd`). */
  night?: boolean;
  disabled?: boolean;
  /** Disabled because a request is in flight: keeps the label, dims to `--av-btn-disabled-busy-opacity`. */
  busy?: boolean;
  /** 0 to 1: how far a hold has got, drawn as a fill from the left under the label. */
  progress?: Animated.Value;
  /** Decorative arrow icon (prototype `.primary:after`); default `right` for primary/secondary, none for RIDE tones. */
  arrow?: 'left' | 'right' | false;
  /** Decorative icon at the left edge (prototype Today: `.primary .av-icon`). */
  leadingIcon?: AlpineIconName;
  style?: StyleProp<ViewStyle>;
}

function toneStyle(tone: AlpineButtonTone, night: boolean): { box: ViewStyle; ink: string } {
  const day = ALPINE_DAY_COMPONENT;
  switch (tone) {
    case 'secondary':
      return {
        ink: ALPINE_DAY.inkButton,
        box: { ...alpineGradient(day.btnSecondaryFace), ...alpineShadow(day.btnSecondaryShadow) },
      };
    case 'start':
      return {
        ink: ALPINE_START.ink,
        box: { ...alpineGradient(ALPINE_START.face), ...alpineShadow(ALPINE_START.buttonShadow) },
      };
    case 'ride':
      return night
        ? {
            ink: ALPINE_NIGHT_RIDE.actionInk,
            box: {
              backgroundColor: ALPINE_NIGHT_RIDE.actionFace,
              borderColor: ALPINE_NIGHT_RIDE.actionEdge,
              ...alpineShadow([ALPINE_NIGHT_ACTION_SHADOW]),
            },
          }
        : {
            ink: ALPINE_RIDE_ACTION_DAY.ink,
            box: { ...alpineGradient(day.btnAFace), ...alpineShadow(day.btnAShadow) },
          };
    case 'rideEnd':
      return night
        ? {
            ink: ALPINE_NIGHT_RIDE.endInk,
            box: {
              backgroundColor: ALPINE_NIGHT_RIDE.endFace,
              borderColor: ALPINE_NIGHT_RIDE.endEdge,
              ...alpineShadow([ALPINE_NIGHT_ACTION_SHADOW]),
            },
          }
        : {
            ink: ALPINE_RIDE_ACTION_DAY.endInk,
            box: { ...alpineGradient(day.rideEndFace), ...alpineShadow(day.btnAShadow) },
          };
    default:
      return {
        ink: ALPINE_DAY.inkButton,
        box: { ...alpineGradient(day.btnAFace), ...alpineShadow(day.btnAShadow) },
      };
  }
}

export const AlpineButton: React.FC<AlpineButtonProps> = ({
  label,
  tone = 'primary',
  night = false,
  disabled = false,
  busy = false,
  progress,
  arrow,
  leadingIcon,
  onPress,
  onPressIn,
  onPressOut,
  testID,
  accessibilityLabel,
  accessibilityHint,
  accessibilityActions,
  onAccessibilityAction,
  style,
}) => {
  const { width } = useWindowDimensions();
  const column = alpineColumnWidth(width);
  const isRide = tone === 'ride' || tone === 'rideEnd';
  const inert = disabled || busy;
  const arrowSide = arrow === undefined ? (isRide ? false : 'right') : arrow;
  const { box, ink } = toneStyle(tone, night);
  const iconStyle = [styles.icon, tone === 'start' && (!inert || busy) ? { tintColor: ink } : null];
  const minHeight = isRide
    ? ALPINE_BUTTON.rideMinHeight
    : Math.max(ALPINE_BUTTON.minHeight, column * ALPINE_BUTTON.cqwMinHeight);
  const fontSize = isRide
    ? Math.min(Math.max(ALPINE_BUTTON.rideFont.minPx, column * ALPINE_BUTTON.rideFont.cqw), ALPINE_BUTTON.rideFont.maxPx)
    : ALPINE_BUTTON.fontSize;

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityActions={accessibilityActions}
      onAccessibilityAction={onAccessibilityAction}
      accessibilityState={{ disabled: inert, busy }}
      disabled={inert}
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight,
          borderRadius: isRide ? ALPINE_RADIUS.btnCompact : ALPINE_RADIUS.btnA,
          borderColor: ALPINE_DAY.edgeLight,
        },
        inert && !busy ? (night ? [box, styles.disabledNight] : styles.disabled) : box,
        busy ? { opacity: ALPINE_BUSY_OPACITY } : null,
        leadingIcon ? styles.withLeading : null,
        pressed && !inert ? { filter: [{ brightness: (tone === 'start' ? ALPINE_START : ALPINE_BUTTON).pressedBrightness }] } : null,
        style,
      ]}
    >
      {progress ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.progress,
            {
              backgroundColor: ink,
              borderRadius: isRide ? ALPINE_RADIUS.btnCompact : ALPINE_RADIUS.btnA,
              width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
            },
          ]}
        />
      ) : null}
      <Text
        allowFontScaling
        style={[
          styles.label,
          { fontSize, lineHeight: fontSize * ALPINE_BUTTON.lineHeight, color: inert && !busy && !night ? ALPINE_DAY.disabledInk : ink },
        ]}
      >
        {label}
      </Text>
      {leadingIcon ? (
        <View pointerEvents="none" style={[styles.side, styles.leading]}>
          <Image
            accessible={false}
            importantForAccessibility="no"
            source={getAlpineIcon(night ? 'night' : 'day', leadingIcon)}
            style={iconStyle}
          />
        </View>
      ) : null}
      {arrowSide ? (
        <View pointerEvents="none" style={[styles.side, arrowSide === 'left' ? styles.arrowLeft : styles.arrowRight]}>
          <Image
            testID={testID ? `${testID}-arrow` : undefined}
            accessible={false}
            importantForAccessibility="no"
            source={getAlpineIcon(night ? 'night' : 'day', arrowSide === 'left' ? 'ui-arrow-left' : 'ui-arrow-right')}
            style={iconStyle}
          />
        </View>
      ) : null}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  base: {
    width: '100%',
    borderWidth: ALPINE_BUTTON.borderWidth,
    paddingVertical: ALPINE_PAD.button.vertical,
    paddingHorizontal: ALPINE_PAD.button.horizontal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: {
    backgroundColor: ALPINE_DAY.disabledFace,
    borderColor: ALPINE_DAY.disabledEdge,
  },
  /** As the switched off keys on the board UKLAD-JAZDY-02. */
  disabledNight: { opacity: 0.38 },
  progress: { position: 'absolute', left: 0, top: 0, bottom: 0, opacity: 0.28 },
  /** The whole height of the button; Android counts `top: 50%` without the padding, which put the icon too high. */
  side: { position: 'absolute', top: 0, bottom: 0, justifyContent: 'center' },
  icon: { width: 24, height: 24 },
  leading: { left: '8%' },
  withLeading: { paddingHorizontal: 56 },
  /** `right: calc(7% - 7.5px)` = 7% inset shifted 7.5 px outwards. */
  arrowRight: { right: '7%', transform: [{ translateX: 7.5 }] },
  arrowLeft: { left: '7%', transform: [{ translateX: -7.5 }] },
  label: {
    fontFamily: ALPINE_FONT_FAMILY.bold,
    textAlign: 'center',
  },
});
