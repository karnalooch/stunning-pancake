/** One of a set in the field panel: sizes and data. The shared `Row` only knows switches. */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AlpineText } from '../../../presentation/alpine/AlpineText';
import { AlpineTile } from '../../../presentation/alpine/AlpineTile';
import { alpineGradient } from '../../../presentation/alpine/styleHelpers';
import { ALPINE_DAY, ALPINE_NIGHT_RIDE } from '../../../theme/alpineIvory';
import { RIDE_FIELD_FACE } from '../alpine/RideField';
import { editorLook } from './editorLook';

interface ChoiceProps {
  testID: string;
  label: string;
  value?: string;
  /** Read aloud in place of the value. */
  spoken?: string;
  selected: boolean;
  /** Why it cannot be chosen; shown and read aloud. Missing: it can. */
  reason?: string;
  night: boolean;
  onPress: () => void;
}

export function Choice({ testID, label, value, spoken, selected, reason, night, onPress }: ChoiceProps) {
  const off = reason !== undefined;
  const ink = night ? ALPINE_NIGHT_RIDE.ink : ALPINE_DAY.inkButton;
  return (
    <AlpineTile
      testID={testID}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, selected, disabled: off }}
      accessibilityLabel={[label, spoken ?? value, reason].filter(Boolean).join(', ')}
      // Stays a control when unavailable, so a screen reader can reach the reason.
      onPress={off || selected ? () => undefined : onPress}
      style={[
        styles.tile,
        night ? [RIDE_FIELD_FACE.night, styles.night] : null,
        selected ? { borderWidth: 2, borderColor: editorLook(night).mark } : null,
        off ? styles.off : null,
      ]}
    >
      <View style={styles.line}>
        <AlpineText variant="label" color={ink}>
          {label}
        </AlpineText>
        <AlpineText color={ink}>{[value, selected ? '✓' : null].filter(Boolean).join(' ')}</AlpineText>
      </View>
      {reason ? (
        <AlpineText variant="caption" color={editorLook(night).ink}>
          {reason}
        </AlpineText>
      ) : null}
    </AlpineTile>
  );
}

const styles = StyleSheet.create({
  tile: { minHeight: 56, justifyContent: 'center', paddingHorizontal: 13.6 },
  // Over the day gradient of the tile, which a background colour would not cover.
  night: alpineGradient({ colors: [ALPINE_NIGHT_RIDE.speedFace, ALPINE_NIGHT_RIDE.speedFace] }),
  off: { opacity: 0.6 },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
});
