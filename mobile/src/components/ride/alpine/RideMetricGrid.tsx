import React from 'react';
import { StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { AlpineText } from '../../../presentation/alpine/AlpineText';
import { rideClock, rideMinutes } from '../../../presentation/alpine/rideFormat';
import { alpineColumnWidth } from '../../../presentation/alpine/styleHelpers';
import { ALPINE_DAY, ALPINE_FONT_FAMILY, ALPINE_NIGHT_RIDE, ALPINE_TYPE } from '../../../theme/alpineIvory';
import { RideField } from './RideField';
import { useRideSeconds } from './useRideSeconds';

export interface RideMetric {
  label: string;
  value: string;
  unit?: string;
  /** What the missing value means, e.g. "Brak pomiaru". */
  note?: string;
  /** Read aloud in place of the value, e.g. why there is only a dash. */
  spoken?: string;
  /** Why there is only a dash, under it; on the ride screen only. */
  cause?: string;
  testID?: string;
  /** The running ride time; `value` is then not used. */
  clock?: { elapsedS: number; running: boolean; visible: boolean };
}

/** Below this much room the numbers no longer fit side by side (17.5rem). */
const TWO_COLUMNS_MIN_WIDTH = 280;

type CellProps = {
  metric: RideMetric;
  spoken?: string;
  size: number;
  /** A field of the ride screen; without it a plain cell under a line (the summary). */
  field: boolean;
  compact: boolean;
  night: boolean;
  style: StyleProp<ViewStyle>;
};

function MetricCell({ metric, spoken, size, field, compact, night, style }: CellProps) {
  const { label, value, unit, note, testID } = metric;
  const accessibilityLabel = `${label}: ${spoken ?? metric.spoken ?? note ?? [value, unit].filter(Boolean).join(' ')}`;
  if (field) {
    return <RideField {...{ label, value, unit, note, cause: metric.cause, testID, accessibilityLabel, size, compact, night, style }} />;
  }
  const ink = night ? ALPINE_NIGHT_RIDE.ink : ALPINE_DAY.ink;
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={accessibilityLabel}
      style={[styles.cell, { borderTopColor: night ? ALPINE_NIGHT_RIDE.gridBorder : ALPINE_DAY.line }, style]}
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
  );
}

/** The only part that redraws every second; a screen reader gets a new text once a minute. */
function ClockCell({ clock, ...cell }: CellProps & { clock: NonNullable<RideMetric['clock']> }) {
  const seconds = useRideSeconds(clock.elapsedS, clock.running, clock.visible);
  const value = rideClock(seconds);
  return (
    <MetricCell
      {...cell}
      metric={{ ...cell.metric, value }}
      spoken={clock.running ? rideMinutes(seconds) : value}
    />
  );
}

/** `.ride-grid`: two columns of label + number; one column when the text is enlarged. */
export const RideMetricGrid: React.FC<{
  metrics: RideMetric[];
  fields?: boolean;
  compact?: boolean;
  /** Enlarges the numbers on a tall phone. */
  numbers?: number;
  night?: boolean;
}> = ({
  metrics,
  fields = false,
  compact = false,
  numbers = 1,
  night = false,
}) => {
  const { width, fontScale = 1 } = useWindowDimensions();
  const column = alpineColumnWidth(width);
  const oneColumn = column / fontScale < TWO_COLUMNS_MIN_WIDTH;
  const { minRem, cqw, maxRem } = ALPINE_TYPE.rideMetric;
  const size = Math.min(Math.max(minRem * 16, (column * cqw) / 100), maxRem * 16) * numbers;

  return (
    <View style={[styles.grid, fields ? styles.fields : null]}>
      {metrics.map((metric) => {
        const cell: CellProps = {
          metric,
          size,
          field: fields,
          compact,
          night,
          style: { flexGrow: 1, flexBasis: oneColumn ? '100%' : '45%' },
        };
        return metric.clock ? (
          <ClockCell key={metric.label} clock={metric.clock} {...cell} />
        ) : (
          <MetricCell key={metric.label} {...cell} />
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 9.6, rowGap: 4.8 },
  // Fills the height it gets: on a tall phone the fields grow instead of leaving a hole.
  fields: { rowGap: 9.6, flexGrow: 1, alignContent: 'stretch' },
  cell: { borderTopWidth: 1, paddingTop: 8.8, paddingBottom: 10.4, paddingHorizontal: 4.8 },
  unit: { fontFamily: ALPINE_FONT_FAMILY.regular, fontSize: 14, letterSpacing: 0 },
});
