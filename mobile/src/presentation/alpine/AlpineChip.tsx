import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { ALPINE_DAY_COMPONENT, ALPINE_FONT_FAMILY, ALPINE_NIGHT_RIDE, ALPINE_RADIUS } from '../../theme/alpineIvory';
import { ALPINE_PAD } from '../../theme/alpineIvoryParts';

export interface AlpineChipProps {
  label: string;
  /** Paused state (`data-paused=true`). */
  paused?: boolean;
  /** Night RIDE palette. */
  night?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

/** `.ride-chip`: status chip. The text carries the meaning; colour only supports it. */
export const AlpineChip: React.FC<AlpineChipProps> = ({ label, paused = false, night = false, testID, style }) => {
  const palette = night ? ALPINE_NIGHT_RIDE.chip : ALPINE_DAY_COMPONENT.chip;
  const ink = paused ? palette.pausedInk : palette.ink;
  const face = paused ? palette.pausedFace : palette.face;
  return (
    <View testID={testID} style={[styles.chip, { backgroundColor: face }, style]}>
      <Text allowFontScaling style={[styles.label, { color: ink }]}>
        {label}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  chip: {
    alignSelf: 'flex-start',
    paddingVertical: ALPINE_PAD.chip.vertical,
    paddingHorizontal: ALPINE_PAD.chip.horizontal,
    borderRadius: ALPINE_RADIUS.chip,
  },
  label: {
    fontFamily: ALPINE_FONT_FAMILY.bold,
    fontSize: 16,
    lineHeight: 16 * 1.35,
  },
});
