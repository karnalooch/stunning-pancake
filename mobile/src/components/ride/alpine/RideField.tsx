import React from 'react';
import { StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { AlpineText } from '../../../presentation/alpine/AlpineText';
import { alpineGradient, alpineShadow } from '../../../presentation/alpine/styleHelpers';
import { ALPINE_DAY, ALPINE_FONT_FAMILY, ALPINE_NIGHT_RIDE } from '../../../theme/alpineIvory';
import { ALPINE_RIDE_SPEED_DAY } from '../../../theme/alpineIvoryParts';

/** Background, edge and shadow of every panel on the ride screen. */
export const RIDE_FIELD_FACE = StyleSheet.create({
  day: {
    borderColor: ALPINE_DAY.edgeLight,
    ...alpineGradient(ALPINE_RIDE_SPEED_DAY.face),
    ...alpineShadow([ALPINE_RIDE_SPEED_DAY.shadow]),
  },
  night: {
    backgroundColor: ALPINE_NIGHT_RIDE.speedFace,
    borderColor: ALPINE_NIGHT_RIDE.speedBorder,
    ...alpineShadow([ALPINE_NIGHT_RIDE.speedShadow]),
  },
});

interface RideFieldProps {
  label: string;
  value: string;
  unit?: string;
  note?: string | null;
  /** Why there is only a dash. It shares the height of the number, so the fields do not move. */
  cause?: string;
  /** Read aloud in place of all the texts above. */
  accessibilityLabel: string;
  /** Font size of the number; the unit and the limit of enlarging follow it. */
  size: number;
  /** The one leading field of the screen: more room around, a larger unit. */
  main?: boolean;
  /** Little height: less room around the number, the same number. */
  compact?: boolean;
  /** A field of a chosen size (#719): one line of text, and a number made smaller only when it does not fit. */
  fit?: boolean;
  night?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

/** Numbers and what stands next to them are not enlarged more. */
const MAX_SCALE = 1.5;

/** One field of the ride screen (#502). Every field looks like this; only the size differs. */
export function RideField({
  label,
  value,
  unit,
  note,
  cause,
  accessibilityLabel,
  size,
  main = false,
  compact = false,
  fit = false,
  night = false,
  testID,
  style,
}: RideFieldProps) {
  const { fontScale = 1 } = useWindowDimensions();
  const ink = night ? ALPINE_NIGHT_RIDE.ink : ALPINE_DAY.ink;
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={accessibilityLabel}
      style={[styles.field, main ? styles.main : null, compact ? styles.compact : null, night ? RIDE_FIELD_FACE.night : RIDE_FIELD_FACE.day, style]}
    >
      <AlpineText
        color={ink}
        style={styles.centred}
        {...(fit ? { numberOfLines: 1, maxFontSizeMultiplier: main ? undefined : MAX_SCALE } : null)}
      >
        {label}
      </AlpineText>
      {cause ? (
        <View style={[styles.withCause, { height: size * 1.2 * Math.min(fontScale, MAX_SCALE) }]}>
          <AlpineText
            color={ink}
            maxFontSizeMultiplier={MAX_SCALE}
            style={[styles.value, { fontSize: size, lineHeight: size * 1.2 - 12 }]}
          >
            {value}
          </AlpineText>
          <AlpineText testID={`${testID}-cause`} color={ink} maxFontSizeMultiplier={MAX_SCALE} style={styles.cause}>
            {cause}
          </AlpineText>
        </View>
      ) : (
        <AlpineText
          color={ink}
          // The numbers are already 2 to 6 times the body text; more would push them off the screen.
          maxFontSizeMultiplier={main ? 1.15 : MAX_SCALE}
          {...(fit ? { numberOfLines: 1, adjustsFontSizeToFit: true } : null)}
          style={[styles.value, { fontSize: size, lineHeight: size * (main ? 1.05 : 1.2), letterSpacing: size * -0.06 }]}
        >
          {value}
          {unit ? (
            <AlpineText
              color={ink}
              maxFontSizeMultiplier={MAX_SCALE}
              style={[styles.unit, main ? styles.mainUnit : null]}
            >
              {` ${unit}`}
            </AlpineText>
          ) : null}
        </AlpineText>
      )}
      {note ? (
        <AlpineText variant={main ? 'body' : 'caption'} color={ink} style={styles.centred}>
          {note}
        </AlpineText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    paddingVertical: 10.4,
    paddingHorizontal: 8,
    borderWidth: 2,
    borderRadius: ALPINE_RIDE_SPEED_DAY.radius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  main: { paddingTop: 18.4 },
  compact: { paddingTop: 5, paddingBottom: 5 },
  value: { fontFamily: ALPINE_FONT_FAMILY.bold, fontVariant: ['tabular-nums'], textAlign: 'center' },
  unit: { fontFamily: ALPINE_FONT_FAMILY.regular, fontSize: 14, letterSpacing: 0 },
  mainUnit: { fontSize: 17.12 },
  withCause: { alignItems: 'center' },
  // Reaches a little into the empty edge of the field.
  cause: { fontSize: 12.5, lineHeight: 15, textAlign: 'center' },
  centred: { textAlign: 'center' },
});
