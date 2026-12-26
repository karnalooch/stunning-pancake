import React from 'react';
import { Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import { useI18n } from '../../../i18n/useI18n';
import { AlpineText } from '../../../presentation/alpine/AlpineText';
import type { Guard } from '../../../ride/guard';
import type { Field, FieldData } from '../../../ride/screenLayout';
import { ALPINE_DAY, ALPINE_FONT_FAMILY, ALPINE_NIGHT_RIDE, ALPINE_TYPE } from '../../../theme/alpineIvory';
import { ALPINE_RIDE_SPEED_DAY } from '../../../theme/alpineIvoryParts';
import { RIDE_FIELD_FACE } from '../alpine/RideField';
import type { RideNumbersProps } from '../alpine/RideNumbers';
import { CAUSE, DRAWN_PADDING, NUMBER_LINE, TEXT_MAX_SCALE, TRACKING_EM, causeFits, fieldWidth, numberSizes } from './fieldSizes';
import { RideValue, type FieldValue } from './RideValue';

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

/** A field with a value: everything but the map. */
export type NumberField = Field & { data: Exclude<FieldData, 'map'> };

interface FieldTextsProps extends FieldValue {
  field: NumberField;
  column: number;
  /** Enlarges the numbers on a tall phone. */
  numbers: number;
  night: boolean;
  testID?: string;
}

/** The name and the number of a field, never cut; also in the editor, so both look the same. */
export function FieldTexts({ field, value, unit, cause, column, numbers, night, testID }: FieldTextsProps) {
  const { t } = useI18n();
  const { fontScale = 1 } = useWindowDimensions();
  const { data, size } = field;
  const { fields, shortFields } = t.rideLayout;
  const short = size === 'small' && fontScale > 1 ? (shortFields as Partial<Record<FieldData, string>>)[data] : undefined;
  const enlarged = Math.min(fontScale, TEXT_MAX_SCALE);
  const label = 16 * (size === 'large' ? fontScale : enlarged);
  const sizes = numberSizes(field, { value, unit, column, numbers, fontScale });
  // Every size is final here, so the phone enlarges nothing once more.
  const own = { allowFontScaling: false, color: night ? ALPINE_NIGHT_RIDE.ink : ALPINE_DAY.ink };
  return (
    <>
      <AlpineText {...own} numberOfLines={1} style={{ fontSize: label, lineHeight: label * ALPINE_TYPE.leadingBody }}>
        {short ?? fields[data]}
      </AlpineText>
      {/* The reason of a missing average stands here only when it fits whole (see `RideGrid`). */}
      {cause && causeFits(cause, size, column, fontScale) ? (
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
    </>
  );
}

interface RideGridFieldProps extends Omit<RideNumbersProps, 'visible'> {
  field: NumberField;
  elevationGainM: number;
  column: number;
  /** The ride card is in front. */
  shown: boolean;
  /** This screen of the grid is the open one. Only it has names for tests and counts seconds. */
  open: boolean;
  guard: Guard;
  /** The field was held, or a screen reader asked to change it. */
  onEdit?: () => void;
}

/** Longer than a touch that begins a swipe, shorter than the hold that ends a ride. */
export const EDIT_HOLD_MS = 600;

/** One field of the grid; "—" wherever the fixed fields have it. */
export function RideGridField({ field, column, compact, numbers, night, shown, open, onEdit, ...facts }: RideGridFieldProps) {
  const { t } = useI18n();
  const { data, size } = field;
  const testID = open ? TEST_IDS[data] : undefined;
  return (
    <RideValue {...facts} data={data} shown={shown && (open || data !== 'time')}>
      {(value) => (
        <Pressable
          testID={testID}
          accessible
          // Not a button: a screen reader offers no "tap" that would do nothing.
          focusable={false}
          delayLongPress={EDIT_HOLD_MS}
          onLongPress={onEdit && facts.guard(onEdit)}
          accessibilityActions={onEdit ? [{ name: 'edit', label: t.rideLayout.changeData }] : undefined}
          onAccessibilityAction={onEdit && facts.guard(onEdit)}
          accessibilityLabel={`${t.rideLayout.fields[data]}: ${value.spoken ?? [value.value, value.unit].filter(Boolean).join(' ')}`}
          style={[
            styles.field,
            size === 'large' ? styles.large : null,
            compact ? styles.compact : null,
            night ? RIDE_FIELD_FACE.night : RIDE_FIELD_FACE.day,
            { width: fieldWidth(size, column) },
          ]}
        >
          <FieldTexts {...value} field={field} column={column} numbers={numbers} night={night} testID={testID} />
        </Pressable>
      )}
    </RideValue>
  );
}

const styles = StyleSheet.create({
  field: {
    paddingVertical: 10.4,
    paddingHorizontal: DRAWN_PADDING,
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
