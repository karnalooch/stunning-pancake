import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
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
  /** Read aloud in place of all the texts above. */
  accessibilityLabel: string;
  /** Font size of the number; the unit and the limit of enlarging follow it. */
  size: number;
  /** The one leading field of the screen: more room around, a larger unit. */
  main?: boolean;
  /** Little height: less room around the number, the same number. */
  compact?: boolean;
  night?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

/** One field of the ride screen (#502). Every field looks like this; only the size differs. */
export function RideField({
  label,
  value,
  unit,
  note,
  accessibilityLabel,
  size,
  main = false,
  compact = false,
  night = false,
  testID,
  style,
}: RideFieldProps) {
  const ink = night ? ALPINE_NIGHT_RIDE.ink : ALPINE_DAY.ink;
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={accessibilityLabel}
      style={[styles.field, main ? styles.main : null, compact ? styles.compact : null, night ? RIDE_FIELD_FACE.night : RIDE_FIELD_FACE.day, style]}
    >
      <AlpineText color={ink} style={styles.centred}>
        {label}
      </AlpineText>
      <AlpineText
        color={ink}
        // The numbers are already 2 to 6 times the body text; more would push them off the screen.
        maxFontSizeMultiplier={main ? 1.15 : 1.5}
        style={[styles.value, { fontSize: size, lineHeight: size * (main ? 1.05 : 1.2), letterSpacing: size * -0.06 }]}
      >
        {value}
        {unit ? (
          <AlpineText
            color={ink}
            maxFontSizeMultiplier={1.5}
            style={[styles.unit, main ? styles.mainUnit : null]}
          >
            {` ${unit}`}
          </AlpineText>
        ) : null}
      </AlpineText>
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
  centred: { textAlign: 'center' },
});
