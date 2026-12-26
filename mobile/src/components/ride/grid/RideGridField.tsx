import React from 'react';
import { useWindowDimensions } from 'react-native';
import { useBatteryPct } from '../../../hooks/useBatteryPct';
import { useI18n } from '../../../i18n/useI18n';
import { rideClock, rideMinutes } from '../../../presentation/alpine/rideFormat';
import type { Guard } from '../../../ride/guard';
import {
  GRID_GAP_DP,
  MIN_LARGE_ROW_HEIGHT_DP,
  MIN_ROW_HEIGHT_DP,
  type Field,
  type FieldData,
  type FieldSize,
} from '../../../ride/screenLayout';
import { ALPINE_TYPE } from '../../../theme/alpineIvory';
import { RideField } from '../alpine/RideField';
import { rideSpeedSize, type RideNumbersProps } from '../alpine/RideNumbers';
import { NO_VALUE, type RideReading } from '../alpine/rideReading';
import { useClock } from '../alpine/RideStatus';
import { useRideSeconds } from '../alpine/useRideSeconds';

/** The side padding of the ride screen, as a part of the column. */
export const RIDE_SIDE = 0.045;

/** From the approved board: readable from the handlebar; the ride time has eight characters. */
const NUMBER = 40;
const SMALL_TIME = 33;
const LABEL_LINE = 16 * ALPINE_TYPE.leadingBody;

/** The least a row needs for its texts, never below the approved minimum of the field. */
export function rowMinHeight(
  size: FieldSize,
  { column, compact, numbers, fontScale }: { column: number; compact: boolean; numbers: number; fontScale: number },
): number {
  const enlarged = Math.min(fontScale, 1.5);
  if (size !== 'large') {
    return Math.max(MIN_ROW_HEIGHT_DP, (compact ? 14 : 24.8) + (LABEL_LINE + NUMBER * 1.2) * enlarged);
  }
  const number = rideSpeedSize(column, numbers) * 1.05 * Math.min(fontScale, 1.15);
  return Math.max(MIN_LARGE_ROW_HEIGHT_DP, (compact ? 14 : 32.8) + LABEL_LINE * fontScale + number);
}

/** The old names stay, so what looks for a field finds it in both looks of the screen. */
const TEST_IDS: Record<Exclude<FieldData, 'map'>, string> = {
  speed: 'ride-speed',
  distance: 'ride-metric-distance',
  time: 'ride-metric-time',
  avgSpeed: 'ride-metric-average',
  elevation: 'ride-metric-elevation',
  clock: 'ride-metric-clock',
  battery: 'ride-metric-battery',
};

interface Value {
  value: string;
  unit?: string;
  /** Read aloud in place of the value. */
  spoken?: string;
}

interface FieldProps extends Omit<RideNumbersProps, 'visible'> {
  field: Field;
  elevationGainM: number;
  column: number;
  /** The ride card is in front. */
  shown: boolean;
  /** This screen of the grid is the open one. Only it has names for tests and counts seconds. */
  open: boolean;
  guard: Guard;
}

function plainValue(data: FieldData, reading: RideReading, elevationGainM: number, unknownAverage: string): Value {
  switch (data) {
    case 'distance':
      return { value: reading.distance, unit: 'km' };
    case 'avgSpeed':
      return { value: reading.average, unit: 'km/h', spoken: reading.noAverage ? unknownAverage : undefined };
    case 'elevation':
      return { value: reading.measured ? String(Math.round(elevationGainM)) : NO_VALUE, unit: 'm' };
    default:
      return { value: reading.speed, unit: 'km/h', spoken: reading.speedSpoken };
  }
}

function Shown({ value, unit, spoken, ...props }: FieldProps & Value) {
  const { t } = useI18n();
  const { fontScale = 1 } = useWindowDimensions();
  const { data, size } = props.field;
  const { fields, shortFields } = t.rideLayout;
  const large = size === 'large';
  const short = size === 'small' && fontScale > 1 ? (shortFields as Partial<Record<FieldData, string>>)[data] : undefined;
  const row = props.column * (1 - 2 * RIDE_SIDE);
  return (
    <RideField
      testID={props.open && data !== 'map' ? TEST_IDS[data] : undefined}
      fit
      main={large}
      compact={props.compact}
      label={short ?? fields[data]}
      value={value}
      unit={unit}
      accessibilityLabel={`${fields[data]}: ${spoken ?? [value, unit].filter(Boolean).join(' ')}`}
      size={large ? rideSpeedSize(props.column, props.numbers) : data === 'time' && size === 'small' ? SMALL_TIME : NUMBER}
      night={props.night}
      style={{ width: size === 'small' ? (row - GRID_GAP_DP) / 2 : row }}
    />
  );
}

function TimeField(props: FieldProps) {
  const { elapsedS, measuring } = props.reading;
  const seconds = useRideSeconds(elapsedS, measuring, props.shown && props.open, props.guard);
  const value = rideClock(seconds);
  return <Shown {...props} value={value} spoken={measuring ? rideMinutes(seconds) : value} />;
}

function ClockField(props: FieldProps) {
  return <Shown {...props} value={useClock(props.shown, props.guard)} />;
}

function BatteryField(props: FieldProps) {
  const pct = useBatteryPct(props.shown, props.guard);
  return <Shown {...props} value={pct == null ? NO_VALUE : String(Math.round(pct))} unit="%" />;
}

/** One field of the grid; "—" wherever the fixed fields have it. */
export function RideGridField(props: FieldProps) {
  const { t } = useI18n();
  const { data } = props.field;
  if (data === 'time') return <TimeField {...props} />;
  if (data === 'clock') return <ClockField {...props} />;
  if (data === 'battery') return <BatteryField {...props} />;
  return <Shown {...props} {...plainValue(data, props.reading, props.elevationGainM, t.rideGap.noAverage)} />;
}
