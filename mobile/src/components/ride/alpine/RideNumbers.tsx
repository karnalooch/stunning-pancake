import React from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useI18n } from '../../../i18n/useI18n';
import { alpineColumnWidth } from '../../../presentation/alpine/styleHelpers';
import { ALPINE_TYPE } from '../../../theme/alpineIvory';
import { RideField } from './RideField';
import { RideMetricGrid } from './RideMetricGrid';
import type { RideReading } from './rideReading';

export interface RideNumbersProps {
  reading: RideReading;
  /** Little height: every field gives up some room around its number. */
  compact: boolean;
  /** Enlarges the numbers on a tall phone. */
  numbers: number;
  visible: boolean;
  night: boolean;
}

/** The size of the leading number: `clamp(3rem, 23cqw, 6rem)`. */
export function rideSpeedSize(column: number, numbers: number): number {
  const { minRem, cqw, maxRem } = ALPINE_TYPE.rideSpeed;
  return Math.min(Math.max(minRem * 16, (column * cqw) / 100), maxRem * 16) * numbers;
}

/**
 * The four fixed fields of the ride screen: speed, distance, ride time and average. They stay the
 * way back when the configurable grid (#719) fails, so nothing here may depend on it.
 */
export function RideNumbers({ reading, compact, numbers, visible, night }: RideNumbersProps) {
  const { t } = useI18n();
  const { width, fontScale = 1 } = useWindowDimensions();
  const column = alpineColumnWidth(width);
  const speedSize = rideSpeedSize(column, numbers);
  const text = t.rideAlpine;
  const { speed, noAverage } = reading;
  return (
    <>
      <RideField
        testID="ride-speed"
        main
        compact={compact}
        label={text.speed}
        value={speed}
        unit="km/h"
        accessibilityLabel={`${text.speed}: ${reading.speedSpoken}`}
        // A fifth character next to an enlarged unit would push the unit to another line.
        size={fontScale > 1 && speed.length > 4 ? speedSize * 0.84 : speedSize}
        night={night}
        style={[
          styles.speed,
          compact ? styles.speedCompact : { minHeight: Math.min(Math.max(140, column * 0.48), 208) },
        ]}
      />

      <View testID="active-ride-metrics" style={styles.metrics}>
        <RideMetricGrid
          fields
          compact={compact}
          numbers={numbers}
          night={night}
          metrics={[
            { label: text.distance, value: reading.distance, unit: 'km', testID: 'ride-metric-distance' },
            {
              label: text.time,
              value: '',
              clock: { elapsedS: reading.elapsedS, running: reading.measuring, visible },
              testID: 'ride-metric-time',
            },
            {
              label: text.avgSpeed,
              value: reading.average,
              unit: 'km/h',
              spoken: noAverage ? t.rideGap.noAverage : undefined,
              cause: noAverage ? t.rideGap.noAverageShort : undefined,
              testID: 'ride-metric-average',
            },
          ]}
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  speed: { marginTop: 9.6, marginBottom: 9.6, flexGrow: 3 },
  speedCompact: { minHeight: 116 },
  metrics: { flexGrow: 2 },
});
