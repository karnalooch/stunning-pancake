import React from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { AlpineText } from '../../../presentation/alpine/AlpineText';
import { alpineColumnWidth } from '../../../presentation/alpine/styleHelpers';
import { ALPINE_DAY, ALPINE_FONT_FAMILY, ALPINE_NIGHT_RIDE, ALPINE_TYPE } from '../../../theme/alpineIvory';

export interface RideMetric {
  label: string;
  value: string;
  unit?: string;
  /** What the missing value means, e.g. "Brak pomiaru". */
  note?: string;
  testID?: string;
}

/** Below this much room the numbers no longer fit side by side (17.5rem). */
const TWO_COLUMNS_MIN_WIDTH = 280;

/** `.ride-grid`: two columns of label + number; one column when the text is enlarged. */
export const RideMetricGrid: React.FC<{ metrics: RideMetric[]; night?: boolean }> = ({
  metrics,
  night = false,
}) => {
  const { width, fontScale = 1 } = useWindowDimensions();
  const column = alpineColumnWidth(width);
  const oneColumn = column / fontScale < TWO_COLUMNS_MIN_WIDTH;
  const { minRem, cqw, maxRem } = ALPINE_TYPE.rideMetric;
  const size = Math.min(Math.max(minRem * 16, (column * cqw) / 100), maxRem * 16);
  const ink = night ? ALPINE_NIGHT_RIDE.ink : ALPINE_DAY.ink;
  const line = night ? ALPINE_NIGHT_RIDE.gridBorder : ALPINE_DAY.line;

  return (
    <View style={styles.grid}>
      {metrics.map(({ label, value, unit, note, testID }) => (
        <View
          key={label}
          testID={testID}
          accessible
          accessibilityLabel={`${label}: ${note ?? [value, unit].filter(Boolean).join(' ')}`}
          style={[styles.cell, { borderTopColor: line, flexBasis: oneColumn ? '100%' : '45%' }]}
        >
          <AlpineText color={ink}>{label}</AlpineText>
          <AlpineText
            color={ink}
            style={{
              fontFamily: ALPINE_FONT_FAMILY.bold,
              fontSize: size,
              lineHeight: size * 1.2,
              letterSpacing: size * ALPINE_TYPE.trackingDisplay,
              fontVariant: ['tabular-nums'],
            }}
          >
            {value}
            {unit ? <AlpineText color={ink} style={styles.unit}>{` ${unit}`}</AlpineText> : null}
          </AlpineText>
          {note ? (
            <AlpineText variant="caption" color={ink}>
              {note}
            </AlpineText>
          ) : null}
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 9.6, rowGap: 4.8 },
  cell: { flexGrow: 1, borderTopWidth: 1, paddingTop: 8.8, paddingBottom: 10.4, paddingHorizontal: 4.8 },
  unit: { fontFamily: ALPINE_FONT_FAMILY.regular, fontSize: 14, letterSpacing: 0 },
});
