/** Every number of the ride grid is whole and readable (#719, Tester's remarks): counted, not looked at. */
import { readFileSync } from 'fs';
import { join } from 'path';
import {
  CAUSE,
  CAUSE_CHAR_EM,
  DASH_EM,
  DRAWN_PADDING,
  FIELD_PADDING,
  MIN_NUMBER,
  MIN_SMALL_TIME,
  SEPARATOR_EM,
  UNIT_EM,
  causeFits,
  fieldWidth,
  numberSizes,
  rowMinHeight,
  rowWeight,
  valueEm,
} from '../../src/components/ride/grid/fieldSizes';
import { stringsEn } from '../../src/i18n/strings.en';
import { stringsPl } from '../../src/i18n/strings.pl';
import type { Field, FieldData, FieldSize } from '../../src/ride/screenLayout';

/** Widths of single characters read from the font file (tables cmap and hmtx), in parts of the size. */
function font(name: 'Bold' | 'Regular') {
  const file = readFileSync(join(__dirname, `../../assets/fonts/InstrumentSans-${name}.ttf`));
  const tables = new Map(
    Array.from({ length: file.readUInt16BE(4) }, (_, i) => {
      const at = 12 + 16 * i;
      return [file.toString('latin1', at, at + 4), file.readUInt32BE(at + 8)] as const;
    }),
  );
  const cmap = tables.get('cmap')!;
  const map = Array.from({ length: file.readUInt16BE(cmap + 2) }, (_, i) => cmap + file.readUInt32BE(cmap + 8 + 8 * i))
    .find((at) => file.readUInt16BE(at) === 4)!;
  const segments = file.readUInt16BE(map + 6) / 2;
  const glyph = (code: number): number => {
    for (let i = 0; i < segments; i += 1) {
      if (file.readUInt16BE(map + 14 + 2 * i) < code) continue;
      const first = file.readUInt16BE(map + 16 + 2 * (segments + i));
      const delta = file.readUInt16BE(map + 16 + 2 * (2 * segments + i));
      const rangeAt = map + 16 + 2 * (3 * segments + i);
      const range = file.readUInt16BE(rangeAt);
      if (first > code) return 0;
      if (range === 0) return (code + delta) & 0xffff;
      return (file.readUInt16BE(rangeAt + range + 2 * (code - first)) + delta) & 0xffff;
    }
    return 0;
  };
  const known = file.readUInt16BE(tables.get('hhea')! + 34);
  return (text: string) =>
    [...text].reduce((sum, char) => {
      const id = glyph(char.codePointAt(0)!);
      if (id === 0) throw new Error(`no ${char} in the font`);
      return sum + file.readUInt16BE(tables.get('hmtx')! + 4 * Math.min(id, known - 1));
    }, 0) / file.readUInt16BE(tables.get('head')! + 18);
}
const bold = font('Bold');
const regular = font('Regular');

const COLUMNS = [320, 360, 393, 412, 454];
const SCALES = [1, 1.15, 1.3, 1.5, 2];
const SIZES: FieldSize[] = ['small', 'wide', 'large'];
const VALUES: [FieldData, string, string?][] = [
  ['speed', '8,4', 'km/h'], ['speed', '27,5', 'km/h'], ['speed', '100,0', 'km/h'], ['speed', '—', 'km/h'],
  ['avgSpeed', '23,1', 'km/h'], ['avgSpeed', '—', 'km/h'],
  ['distance', '0,0', 'km'], ['distance', '132,4', 'km'], ['distance', '999,9', 'km'],
  ['time', '01:24:36'], ['time', '10:00:00'], ['time', '23:59:59'],
  ['elevation', '184', 'm'], ['elevation', '9999', 'm'], ['clock', '14:32'], ['battery', '100', '%'],
];
const every = <T>(run: (at: { column: number; fontScale: number; numbers: number }) => T) =>
  COLUMNS.flatMap((column) => SCALES.flatMap((fontScale) => [1, 1.2].map((numbers) => run({ column, fontScale, numbers }))));

test('the widths are those of the font of the app', () => {
  for (const separator of [',', '.', ':']) expect(bold(separator)).toBeCloseTo(SEPARATOR_EM, 3);
  expect(bold('—')).toBeCloseTo(DASH_EM, 3);
  for (const [unit, em] of Object.entries(UNIT_EM)) {
    expect(em).toBeGreaterThanOrEqual(regular(` ${unit}`));
    expect(em).toBeLessThan(regular(` ${unit}`) + 0.01);
  }
});

test.each(SIZES.flatMap((size) => VALUES.map(([data, value, unit]) => [size, data, value, unit] as const)))(
  '%s %s "%s": whole, and not smaller than on the board',
  (size, data, value, unit) => {
    every((at) => {
      const sizes = numberSizes({ data, size }, { value, unit, ...at });
      const width = sizes.number * valueEm(value) + sizes.unit * (unit ? UNIT_EM[unit]! : 0);
      expect(width).toBeLessThanOrEqual(fieldWidth(size, at.column) - 4 - 2 * FIELD_PADDING + 0.001);
      // What is drawn has 2 dp to spare, so rounding does not move the unit to another line.
      expect(width + 2).toBeLessThanOrEqual(fieldWidth(size, at.column) - 4 - 2 * DRAWN_PADDING + 0.001);
      expect(sizes.number).toBeGreaterThanOrEqual((data === 'time' && size === 'small' ? MIN_SMALL_TIME : MIN_NUMBER) - 0.001);
      if (unit) expect(sizes.unit).toBeGreaterThanOrEqual(12);
    });
  },
);

test('a number too long for its limit is still whole', () => {
  const sizes = numberSizes({ data: 'distance', size: 'small' }, { value: '12345,6', unit: 'km', column: 320, numbers: 1, fontScale: 2 });
  expect(sizes.number).toBeLessThan(MIN_NUMBER);
  expect(sizes.number * valueEm('12345,6') + sizes.unit * UNIT_EM.km!).toBeLessThanOrEqual(fieldWidth('small', 320) - 12 + 0.001);
});

test.each([0, 100])('a window %i dp wide still gets text sizes above zero', (column) => {
  for (const size of SIZES) {
    for (const [data, value, unit] of VALUES) {
      const sizes = numberSizes({ data, size }, { value, unit, column, numbers: 1, fontScale: 2 });
      expect(sizes.number).toBeGreaterThanOrEqual(1);
      if (unit) expect(sizes.unit).toBeGreaterThanOrEqual(1);
    }
  }
});

test('the sizes of the board at 360 dp', () => {
  const at = { column: 360, numbers: 1.2, fontScale: 1 };
  expect(numberSizes({ data: 'distance', size: 'small' }, { value: '32,4', unit: 'km', ...at })).toEqual({ number: 40, unit: 14 });
  expect(Math.floor(numberSizes({ data: 'time', size: 'small' }, { value: '01:24:36', ...at }).number)).toBe(33);
  expect(numberSizes({ data: 'speed', size: 'large' }, { value: '27,5', unit: 'km/h', ...at }).number).toBeCloseTo(99.4, 1);
});

test('names and the reason of a missing average keep to one line where they are drawn', () => {
  for (const { rideLayout, rideGap } of [stringsPl, stringsEn]) {
    const names = { ...rideLayout.fields, ...rideLayout.shortFields } as Record<string, string>;
    every(({ column, fontScale }) => {
      const room = fieldWidth('small', column) - 4 - 2 * FIELD_PADDING;
      const small = fontScale > 1 ? names : (rideLayout.fields as Record<string, string>);
      for (const [data, name] of Object.entries(small)) {
        if (data !== 'map') expect(regular(name) * 16 * Math.min(fontScale, 1.5)).toBeLessThanOrEqual(room);
      }
      for (const name of Object.values(rideLayout.fields)) {
        expect(regular(name) * 16 * fontScale).toBeLessThanOrEqual(fieldWidth('large', column) - 12);
      }
    });
    const cause = rideGap.noAverageShort;
    expect(regular(cause) * CAUSE.size).toBeLessThanOrEqual(cause.length * CAUSE_CHAR_EM * CAUSE.size);
    expect([1, 2].map((scale) => SIZES.map((size) => causeFits(cause, size, 360, scale)))).toEqual([
      [true, true, true],
      [false, true, true],
    ]);
  }
});

const rows = (fields: Field['size'][], fontScale: number) => {
  const compact = 800 / fontScale < 700;
  return fields.map((size) => rowMinHeight(size, { column: 360, compact, numbers: 800 / fontScale >= 780 ? 1.2 : 1, fontScale }));
};

test('360 x 800, text 200%: the default fields fit in the height the board has for them, without scrolling', () => {
  // Board 23: from the bottom of the status bar (97 dp) to the dots (527 dp).
  const used = rows(['large', 'small', 'wide'], 2).reduce((sum, height) => sum + height, 2 * 9.6 + 9.6 + 4);
  expect(used).toBeLessThanOrEqual(527 - 97);
});

test('text 100%: the approved least heights and 3 to 1; text 200%: the large field gives room to the small ones', () => {
  expect(rows(['large', 'small', 'wide'], 1)).toEqual([172, 96, 96]);
  expect([1, 1.5, 2, 3].map((scale) => rowWeight('large', scale))).toEqual([3, 2.25, 1.5, 1.5]);
  expect(rowWeight('small', 2)).toBe(1);
});
