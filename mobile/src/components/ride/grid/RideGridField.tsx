import React from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useBatteryPct } from '../../../hooks/useBatteryPct';
import { useI18n } from '../../../i18n/useI18n';
import { AlpineText } from '../../../presentation/alpine/AlpineText';
import { rideClock, rideMinutes } from '../../../presentation/alpine/rideFormat';
import type { Guard } from '../../../ride/guard';
import type { Field, FieldData } from '../../../ride/screenLayout';
import { ALPINE_DAY, ALPINE_FONT_FAMILY, ALPINE_NIGHT_RIDE, ALPINE_TYPE } from '../../../theme/alpineIvory';
import { ALPINE_RIDE_SPEED_DAY } from '../../../theme/alpineIvoryParts';
import { RIDE_FIELD_FACE } from '../alpine/RideField';
import type { RideNumbersProps } from '../alpine/RideNumbers';
import { NO_VALUE, type RideReading } from '../alpine/rideReading';
import { useClock } from '../alpine/RideStatus';
import { useRideSeconds } from '../alpine/useRideSeconds';
import { CAUSE, FIELD_PADDING, NUMBER_LINE, TEXT_MAX_SCALE, TRACKING_EM, causeFits, fieldWidth, numberSizes } from './fieldSizes';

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
  /** Why there is only a dash, under it. */
  cause?: string;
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

function plainValue(data: FieldData, reading: RideReading, elevationGainM: number): Value {
  switch (data) {
    case 'distance':
      return { value: reading.distance, unit: 'km' };
    case 'elevation':
      return { value: reading.measured ? String(Math.round(elevationGainM)) : NO_VALUE, unit: 'm' };
    default:
      return { value: reading.speed, unit: 'km/h', spoken: reading.speedSpoken };
  }
}

function Shown({ value, unit, spoken, cause, ...props }: FieldProps & Value) {
  const { t } = useI18n();
  const { fontScale = 1 } = useWindowDimensions();
  const { column, compact, night, field } = props;
  const { data, size } = field;
  const { fields, shortFields } = t.rideLayout;
  const large = size === 'large';
  const short = size === 'small' && fontScale > 1 ? (shortFields as Partial<Record<FieldData, string>>)[data] : undefined;
  const testID = props.open && data !== 'map' ? TEST_IDS[data] : undefined;
  const ink = night ? ALPINE_NIGHT_RIDE.ink : ALPINE_DAY.ink;
  const enlarged = Math.min(fontScale, TEXT_MAX_SCALE);
  const label = 16 * (large ? fontScale : enlarged);
  const sizes = numberSizes(field, { value, unit, column, numbers: props.numbers, fontScale });
  // Every size is final here, so the phone enlarges nothing once more.
  const own = { allowFontScaling: false, color: ink };
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={`${fields[data]}: ${spoken ?? [value, unit].filter(Boolean).join(' ')}`}
      style={[
        styles.field,
        large ? styles.large : null,
        compact ? styles.compact : null,
        night ? RIDE_FIELD_FACE.night : RIDE_FIELD_FACE.day,
        { width: fieldWidth(size, column) },
      ]}
    >
      <AlpineText {...own} numberOfLines={1} style={{ fontSize: label, lineHeight: label * ALPINE_TYPE.leadingBody }}>
        {short ?? fields[data]}
      </AlpineText>
      {cause ? (
        <>
          <AlpineText {...own} style={[styles.value, { fontSize: CAUSE.dash, lineHeight: CAUSE.dashLine }]}>
            {value}
          </AlpineText>
          <AlpineText
            {...own}
            testID={testID && `${testID}-cause`}
            style={{ fontSize: CAUSE.size * enlarged, lineHeight: CAUSE.line * enlarged }}
          >
            {cause}
          </AlpineText>
        </>
      ) : (
        <AlpineText
          {...own}
          style={[
            styles.value,
            { fontSize: sizes.number, lineHeight: sizes.number * NUMBER_LINE, letterSpacing: sizes.number * TRACKING_EM },
          ]}
        >
          {value}
          {unit ? <AlpineText {...own} style={[styles.unit, { fontSize: sizes.unit }]}>{` ${unit}`}</AlpineText> : null}
        </AlpineText>
      )}
    </View>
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

/** The reason of a missing average stands in the field only when it fits there whole (see `RideGrid`). */
function AverageField(props: FieldProps) {
  const { t } = useI18n();
  const { fontScale = 1 } = useWindowDimensions();
  const { average, noAverage } = props.reading;
  if (!noAverage) return <Shown {...props} value={average} unit="km/h" />;
  const cause = t.rideGap.noAverageShort;
  const fits = causeFits(cause, props.field.size, props.column, fontScale);
  return <Shown {...props} value={average} spoken={t.rideGap.noAverage} cause={fits ? cause : undefined} />;
}

/** One field of the grid; "—" wherever the fixed fields have it. */
export function RideGridField(props: FieldProps) {
  const { data } = props.field;
  if (data === 'time') return <TimeField {...props} />;
  if (data === 'clock') return <ClockField {...props} />;
  if (data === 'battery') return <BatteryField {...props} />;
  if (data === 'avgSpeed') return <AverageField {...props} />;
  return <Shown {...props} {...plainValue(data, props.reading, props.elevationGainM)} />;
}

const styles = StyleSheet.create({
  field: {
    paddingVertical: 10.4,
    paddingHorizontal: FIELD_PADDING,
    borderWidth: 2,
    borderRadius: ALPINE_RIDE_SPEED_DAY.radius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  large: { paddingTop: 18.4 },
  compact: { paddingTop: 5, paddingBottom: 5 },
  value: { fontFamily: ALPINE_FONT_FAMILY.bold, fontVariant: ['tabular-nums'], textAlign: 'center' },
  unit: { fontFamily: ALPINE_FONT_FAMILY.regular, letterSpacing: 0 },
});
