/** One of a set in the field panel: sizes and data. The shared `Row` only knows switches. */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AlpineText } from '../../../presentation/alpine/AlpineText';
import { AlpineTile } from '../../../presentation/alpine/AlpineTile';
import { ALPINE_DAY } from '../../../theme/alpineIvory';

interface ChoiceProps {
  testID: string;
  label: string;
  value?: string;
  selected: boolean;
  /** Why it cannot be chosen; shown and read aloud. Missing: it can. */
  reason?: string;
  onPress: () => void;
}

export function Choice({ testID, label, value, selected, reason, onPress }: ChoiceProps) {
  const off = reason !== undefined;
  return (
    <AlpineTile
      testID={testID}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, selected, disabled: off }}
      accessibilityLabel={[label, value, reason].filter(Boolean).join(', ')}
      // Stays a control when unavailable, so a screen reader can reach the reason.
      onPress={off || selected ? () => undefined : onPress}
      style={[styles.tile, selected ? styles.selected : null, off ? styles.off : null]}
    >
      <View style={styles.line}>
        <AlpineText variant="label" color={ALPINE_DAY.inkButton}>
          {label}
        </AlpineText>
        <AlpineText color={ALPINE_DAY.inkButton}>{[value, selected ? '✓' : null].filter(Boolean).join(' ')}</AlpineText>
      </View>
      {reason ? <AlpineText variant="caption">{reason}</AlpineText> : null}
    </AlpineTile>
  );
}

const styles = StyleSheet.create({
  tile: { minHeight: 56, justifyContent: 'center', paddingHorizontal: 13.6 },
  selected: { borderWidth: 2, borderColor: ALPINE_DAY.label },
  off: { opacity: 0.6 },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
});
