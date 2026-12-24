/**
 * Sizes of the texts in the grid of the ride screen, from the boards UKLAD-JAZDY-01 and -02.
 *
 * They are counted from the widths of the app's own font, not left to the phone: shrinking a text
 * "to fit" may cut a number, and a number without its end is a wrong number.
 */
import { GRID_GAP_DP, MIN_LARGE_ROW_HEIGHT_DP, MIN_ROW_HEIGHT_DP, type Field, type FieldSize } from '../../../ride/screenLayout';
import { ALPINE_TYPE } from '../../../theme/alpineIvory';
import { rideSpeedSize } from '../alpine/RideNumbers';

/** The side padding of the ride screen, as a part of the column. */
export const RIDE_SIDE = 0.045;
/** Readable from the handlebar. A smaller number is allowed only when it would not be whole. */
export const MIN_NUMBER = 40;
export const MIN_SMALL_TIME = 33;
/** Between the text and the edge of the field; the long ride time stands a little further. */
export const FIELD_PADDING = 4;
/** The field is drawn with a dp less on each side: a text rounded to whole pixels keeps to one line. */
export const DRAWN_PADDING = FIELD_PADDING - 1;
const TIME_PADDING = 16;
const BORDERS = 4;

/** Labels, units and small numbers grow with the text of the phone up to this. */
export const TEXT_MAX_SCALE = 1.5;
const LARGE_NUMBER_MAX_SCALE = 1.15;
const UNIT = 14;
const LARGE_UNIT = 17.12;
/** A longer value takes room from its unit first. */
const MIN_UNIT = 12;
/** Tight, because the numbers have nothing below the line but a comma. */
export const NUMBER_LINE = 1.05;
const LABEL_LINE = 16 * ALPINE_TYPE.leadingBody;

/** Widths in Instrument Sans, in parts of the font size: tabular digits, already with their tracking. */
export const DIGIT_EM = 0.6;
export const SEPARATOR_EM = 0.285;
export const DASH_EM = 0.906;
export const TRACKING_EM = -0.06;
export const UNIT_EM: Record<string, number> = { km: 1.66, 'km/h': 2.7, m: 1.13, '%': 0.99 };

export function valueEm(value: string): number {
  return [...value].reduce(
    (sum, char) => sum + TRACKING_EM + (/\d/.test(char) ? DIGIT_EM : /[.,:]/.test(char) ? SEPARATOR_EM : DASH_EM),
    0,
  );
}

/** The reason of a missing average in place of a number: a dash and one line under it. */
export const CAUSE = { dash: MIN_NUMBER, dashLine: 33, size: 12.5, line: 15 };
/** No character of the reason is on average wider than this. */
export const CAUSE_CHAR_EM = 0.5;

export function fieldWidth(size: FieldSize, column: number): number {
  const row = column * (1 - 2 * RIDE_SIDE);
  return size === 'small' ? (row - GRID_GAP_DP) / 2 : row;
}

export interface TextSizes {
  number: number;
  /** 0 without a unit. */
  unit: number;
}

export function numberSizes(
  { data, size }: Field,
  { value, unit, column, numbers, fontScale }: {
    value: string; unit?: string; column: number; numbers: number; fontScale: number;
  },
): TextSizes {
  const large = size === 'large';
  const smallTime = data === 'time' && size === 'small';
  const enlarged = Math.min(fontScale, TEXT_MAX_SCALE);
  const least = smallTime ? MIN_SMALL_TIME : MIN_NUMBER;
  const wanted = large ? rideSpeedSize(column, numbers) * Math.min(fontScale, LARGE_NUMBER_MAX_SCALE) : MIN_NUMBER * enlarged;
  const inside = fieldWidth(size, column) - BORDERS;
  const em = valueEm(value);
  const unitEm = unit ? (UNIT_EM[unit] ?? unit.length) : 0;
  const wantedUnit = unit ? (large ? LARGE_UNIT : UNIT) * enlarged : 0;

  const beside = inside - 2 * (smallTime ? TIME_PADDING : FIELD_PADDING);
  const number = Math.min(wanted, (beside - wantedUnit * unitEm) / em);
  // Never below 1: a window without room would ask for a text size below zero.
  if (number >= least) return { number: Math.max(1, number), unit: wantedUnit };
  // Down to its limit: the margin and the unit give way before it does.
  const room = inside - 2 * FIELD_PADDING;
  const smaller = unit ? Math.min(wantedUnit, Math.max(MIN_UNIT, (room - least * em) / unitEm)) : 0;
  return { number: Math.max(1, Math.min(least, (room - smaller * unitEm) / em)), unit: smaller };
}

/** The whole reason fits into the field in one line, like in the fixed fields. */
export function causeFits(cause: string, size: FieldSize, column: number, fontScale: number): boolean {
  const width = cause.length * CAUSE_CHAR_EM * CAUSE.size * Math.min(fontScale, TEXT_MAX_SCALE);
  return width <= fieldWidth(size, column) - BORDERS - 2 * FIELD_PADDING;
}

/** With enlarged text the large field gives its room to the small ones: from 3 to 1 down to 1.5 to 1. */
export function rowWeight(size: FieldSize, fontScale: number): number {
  return size === 'large' ? Math.min(3, Math.max(1.5, 4.5 - 1.5 * fontScale)) : 1;
}

/** The least a row needs for its texts, never below the approved minimum of the field. */
export function rowMinHeight(
  size: FieldSize,
  { column, compact, numbers, fontScale }: { column: number; compact: boolean; numbers: number; fontScale: number },
): number {
  if (size === 'large') {
    const number = rideSpeedSize(column, numbers) * NUMBER_LINE * Math.min(fontScale, LARGE_NUMBER_MAX_SCALE);
    return Math.max(MIN_LARGE_ROW_HEIGHT_DP, (compact ? 14 : 32.8) + LABEL_LINE * fontScale + number);
  }
  const enlarged = Math.min(fontScale, TEXT_MAX_SCALE);
  const text = Math.max(MIN_NUMBER * NUMBER_LINE * enlarged, CAUSE.dashLine + CAUSE.line * enlarged);
  return Math.max(MIN_ROW_HEIGHT_DP, (compact ? 14 : 24.8) + LABEL_LINE * enlarged + text);
}
