/**
 * Pure model of the ride screen layout from UKLAD-JAZDY-02 (#719).
 *
 * Read by the grid of the ride screen, which is on (`rideViews.ts`),
 * and changed by its editor. A screen is an ordered list of fields on a two-column
 * grid. Positions are always derived from the order, so fields cannot overlap or
 * leave the grid. Every operation returns a new layout, or the very same object
 * when the change is not allowed.
 */
import type { PersonalStorage } from '../services/accountKeys';

export type FieldData =
  | 'speed'
  | 'avgSpeed'
  | 'distance'
  | 'time'
  | 'elevation'
  | 'clock'
  | 'battery'
  | 'map';
export type FieldSize = 'small' | 'wide' | 'large';
export type ScreenKind = 'numbers' | 'map';

export interface Field {
  data: FieldData;
  size: FieldSize;
}
export interface RideScreen {
  fields: Field[];
}
export interface ScreenLayout {
  screens: RideScreen[];
}
export interface FieldRect {
  data: FieldData;
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface GridSize {
  width: number;
  height: number;
}

export const SCREEN_LAYOUT_VERSION = 1;
export const SCREEN_LAYOUT_STORAGE_KEY = 'ride_screen_layout';
export const PREVIOUS_LAYOUT_STORAGE_KEY = 'ride_screen_layout_previous';
export const MAX_SCREENS = 3;
export const GRID_GAP_DP = 9.6;
export const MIN_ROW_HEIGHT_DP = 96;
export const MIN_LARGE_ROW_HEIGHT_DP = 172;
/**
 * Height every screen must fit in at the minimum field sizes. One value for all
 * phones, so a saved layout never becomes invalid because of the device.
 * Assumed from the 360 x 800 board; to be checked on a phone.
 */
export const GRID_HEIGHT_BUDGET_DP = 540;

const FIELD_DATA: readonly FieldData[] = [
  'speed',
  'avgSpeed',
  'distance',
  'time',
  'elevation',
  'clock',
  'battery',
  'map',
];
const FIELD_SIZES: readonly FieldSize[] = ['small', 'wide', 'large'];

const small = (data: FieldData): Field => ({ data, size: 'small' });

function defaultScreen(kind: ScreenKind): RideScreen {
  return kind === 'map'
    ? { fields: [{ data: 'map', size: 'large' }, small('speed'), small('distance')] }
    : {
        fields: [
          { data: 'speed', size: 'large' },
          small('distance'),
          small('time'),
          // Elevation joins the default only after its fix is confirmed on a phone (#820).
          { data: 'avgSpeed', size: 'wide' },
        ],
      };
}

export function createDefaultScreenLayout(): ScreenLayout {
  return { screens: [defaultScreen('numbers'), defaultScreen('map')] };
}

/** The second screen is the default one with a map, never changed by the rider. */
function hasUntouchedMapScreen({ screens }: ScreenLayout): boolean {
  return screens.length === 2 && JSON.stringify(screens[1]) === JSON.stringify(defaultScreen('map'));
}

/**
 * The screens to show. A version without a map leaves out the untouched default second screen,
 * which would be two stretched fields. It stays in the layout and comes back together with the map;
 * a screen arranged by the rider always shows.
 */
export function shownScreens(layout: ScreenLayout, mapInApp: boolean): RideScreen[] {
  return !mapInApp && hasUntouchedMapScreen(layout) ? layout.screens.slice(0, 1) : layout.screens;
}

/** Rows of the grid: small fields pair up, wide and large ones stand alone. */
export function rowsOf<T extends Field>(fields: readonly T[]): T[][] {
  const rows: T[][] = [];
  for (const field of fields) {
    const last = rows[rows.length - 1];
    if (field.size === 'small' && last?.length === 1 && last[0]?.size === 'small') {
      last.push(field);
    } else {
      rows.push([field]);
    }
  }
  return rows;
}

const isLargeRow = (row: Field[]) => row[0]?.size === 'large';
const minRowHeight = (row: Field[]): number => (isLargeRow(row) ? MIN_LARGE_ROW_HEIGHT_DP : MIN_ROW_HEIGHT_DP);

export function minGridHeight(fields: readonly Field[]): number {
  const rows = rowsOf(fields);
  const gaps = Math.max(0, rows.length - 1) * GRID_GAP_DP;
  return rows.reduce((sum, row) => sum + minRowHeight(row), gaps);
}

export function isValidFields(fields: readonly Field[]): boolean {
  return (
    fields.length > 0 &&
    new Set(fields.map((f) => f.data)).size === fields.length &&
    fields.every((f) => f.data !== 'map' || f.size === 'large') &&
    minGridHeight(fields) <= GRID_HEIGHT_BUDGET_DP
  );
}

/**
 * Rectangles of the fields, in list order. Rows share the height in the ratio
 * 3 (large) to 1, never below their minimum.
 */
export function placeFields(fields: readonly Field[], grid: GridSize): FieldRect[] {
  const rows = rowsOf(fields);
  const heights = rows.map(minRowHeight);
  let free = grid.height - Math.max(0, rows.length - 1) * GRID_GAP_DP;
  // Rows whose share would fall under the minimum keep the minimum; the rest share what is left.
  const flexible = new Set(rows.map((_, i) => i));
  const weight = (i: number) => (isLargeRow(rows[i]!) ? 3 : 1);
  for (let pinned = true; pinned; ) {
    pinned = false;
    const total = [...flexible].reduce((sum, i) => sum + weight(i), 0);
    const unit = free / total;
    for (const i of flexible) {
      if (unit * weight(i) < heights[i]!) {
        flexible.delete(i);
        free -= heights[i]!;
        pinned = true;
        break;
      }
    }
  }
  const total = [...flexible].reduce((sum, i) => sum + weight(i), 0);
  for (const i of flexible) heights[i] = (free / total) * weight(i);

  const half = (grid.width - GRID_GAP_DP) / 2;
  const rects: FieldRect[] = [];
  let y = 0;
  rows.forEach((row, i) => {
    row.forEach((field, column) => {
      rects.push({
        data: field.data,
        x: column * (half + GRID_GAP_DP),
        y,
        width: field.size === 'small' ? half : grid.width,
        height: heights[i]!,
      });
    });
    y += heights[i]! + GRID_GAP_DP;
  });
  return rects;
}

/** Replaces one screen if the new fields are valid, otherwise keeps the layout. */
function withFields(layout: ScreenLayout, screen: number, fields: Field[]): ScreenLayout {
  if (!layout.screens[screen] || !isValidFields(fields)) return layout;
  return { screens: layout.screens.map((s, i) => (i === screen ? { fields } : s)) };
}

function reorder(fields: readonly Field[], from: number, to: number): Field[] {
  const next = [...fields];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/** Drag and drop: changes only the order. */
export function moveField(layout: ScreenLayout, screen: number, from: number, to: number): ScreenLayout {
  const fields = layout.screens[screen]?.fields;
  if (!fields || from === to || !fields[from] || !fields[to]) return layout;
  return withFields(layout, screen, reorder(fields, from, to));
}

/**
 * Snapping while dragging: the index at which the dragged field would sit
 * closest to the finger. Only orders that fit are offered; a tie keeps the
 * field where it is.
 */
export function dropIndex(
  fields: readonly Field[],
  from: number,
  point: { x: number; y: number },
  grid: GridSize,
): number {
  const dragged = fields[from];
  if (!dragged) return from;
  const distance = (order: readonly Field[]) => {
    const rect = placeFields(order, grid).find((r) => r.data === dragged.data)!;
    return Math.hypot(rect.x + rect.width / 2 - point.x, rect.y + rect.height / 2 - point.y);
  };
  let best = from;
  let bestDistance = distance(fields);
  for (let to = 0; to < fields.length; to += 1) {
    const order = reorder(fields, from, to);
    if (!isValidFields(order)) continue;
    const candidate = distance(order);
    if (candidate < bestDistance) {
      best = to;
      bestDistance = candidate;
    }
  }
  return best;
}

/** How far a finger has to pull a corner before the field changes its size. */
export const RESIZE_STEP_DP = 48;

/**
 * Snapping while resizing: the size asked for by a corner dragged by `by`.
 * Down makes a field large, up makes it low again; right makes it full width,
 * left halves it. Whether it fits is for `resizeField` to say.
 */
export function sizeForDrag(current: FieldSize, by: { x: number; y: number }, gridWidth: number): FieldSize {
  const large = current === 'large' ? by.y > -RESIZE_STEP_DP : by.y > RESIZE_STEP_DP;
  if (large) return 'large';
  const quarter = gridWidth / 4;
  return (current === 'small' ? by.x > quarter : by.x > -quarter) ? 'wide' : 'small';
}

/** A size that does not fit is refused; no other field is removed or shrunk. */
export function resizeField(
  layout: ScreenLayout,
  screen: number,
  index: number,
  size: FieldSize,
): ScreenLayout {
  const fields = layout.screens[screen]?.fields;
  if (!fields?.[index] || fields[index]!.size === size) return layout;
  return withFields(layout, screen, fields.map((f, i) => (i === index ? { ...f, size } : f)));
}

/**
 * Picks the data of a field. Data already on the screen swaps places. The map
 * exists only as a large field: a swap moves it together with its size.
 */
export function setFieldData(
  layout: ScreenLayout,
  screen: number,
  index: number,
  data: FieldData,
): ScreenLayout {
  const fields = layout.screens[screen]?.fields;
  const current = fields?.[index];
  if (!fields || !current || current.data === data) return layout;
  const other = fields.findIndex((f) => f.data === data);
  const next = [...fields];
  if (other < 0) {
    next[index] = { data, size: data === 'map' ? 'large' : current.size };
  } else if (data === 'map' || current.data === 'map') {
    next[index] = fields[other]!;
    next[other] = current;
  } else {
    next[index] = { data, size: current.size };
    next[other] = { data: current.data, size: fields[other]!.size };
  }
  return withFields(layout, screen, next);
}

export function addField(layout: ScreenLayout, screen: number, field: Field): ScreenLayout {
  const fields = layout.screens[screen]?.fields;
  return fields ? withFields(layout, screen, [...fields, { ...field }]) : layout;
}

/** The last field of a screen cannot be removed; remove the screen instead. */
export function removeField(layout: ScreenLayout, screen: number, index: number): ScreenLayout {
  const fields = layout.screens[screen]?.fields;
  if (!fields?.[index]) return layout;
  return withFields(layout, screen, fields.filter((_, i) => i !== index));
}

/** Where the default second screen is left out, the rider's own one takes its place. */
export function addScreen(layout: ScreenLayout, kind: ScreenKind, mapInApp: boolean): ScreenLayout {
  if (!mapInApp && hasUntouchedMapScreen(layout)) return { screens: [layout.screens[0]!, defaultScreen(kind)] };
  if (layout.screens.length >= MAX_SCREENS) return layout;
  return { screens: [...layout.screens, defaultScreen(kind)] };
}

/**
 * Where the default second screen would be left out it comes back in the place of the last own one
 * (decision of 24.12.2026): nobody sees that it is gone, so it must not disappear for good.
 */
export function removeScreen(layout: ScreenLayout, screen: number, mapInApp: boolean): ScreenLayout {
  if (layout.screens.length <= 1 || !layout.screens[screen]) return layout;
  const screens = layout.screens.filter((_, i) => i !== screen);
  return { screens: !mapInApp && screens.length === 1 ? [...screens, defaultScreen('map')] : screens };
}

export function serializeScreenLayout(layout: ScreenLayout): string {
  return JSON.stringify({ version: SCREEN_LAYOUT_VERSION, screens: layout.screens });
}

function parseField(raw: unknown): Field | null {
  if (!raw || typeof raw !== 'object') return null;
  const { data, size } = raw as Partial<Field>;
  return FIELD_DATA.includes(data!) && FIELD_SIZES.includes(size!) ? { data: data!, size: size! } : null;
}

/** Stored text to a layout; null when damaged, against the grid rules or of an unknown version. */
function readScreenLayout(raw: string | undefined): ScreenLayout | null {
  try {
    const stored = JSON.parse(raw ?? 'null') as { version?: unknown; screens?: unknown } | null;
    if (stored?.version !== SCREEN_LAYOUT_VERSION || !Array.isArray(stored.screens)) return null;
    if (stored.screens.length < 1 || stored.screens.length > MAX_SCREENS) return null;
    const screens: RideScreen[] = [];
    for (const screen of stored.screens as { fields?: unknown }[]) {
      if (!Array.isArray(screen?.fields)) return null;
      const fields = screen.fields.map(parseField);
      if (fields.includes(null) || !isValidFields(fields as Field[])) return null;
      screens.push({ fields: fields as Field[] });
    }
    return { screens };
  } catch {
    return null;
  }
}

/** Anything that cannot be read gives the whole default layout. */
export function parseScreenLayout(raw: string | undefined): ScreenLayout {
  return readScreenLayout(raw) ?? createDefaultScreenLayout();
}

/** Of one account (#471): `accountStorage`. */
type LayoutStorage = PersonalStorage;

/** Reading never writes, so a layout of a newer app version survives a rollback. */
export function loadScreenLayout(storage: LayoutStorage): ScreenLayout {
  try {
    return parseScreenLayout(storage.getString(SCREEN_LAYOUT_STORAGE_KEY));
  } catch {
    return createDefaultScreenLayout();
  }
}

/** Throws unless the layout is really stored: the fallback storage, and that of another account, drop writes silently. */
export function saveScreenLayout(storage: LayoutStorage, layout: ScreenLayout): void {
  const text = serializeScreenLayout(layout);
  storage.set(SCREEN_LAYOUT_STORAGE_KEY, text);
  if (storage.getString(SCREEN_LAYOUT_STORAGE_KEY) !== text) throw new Error('The layout was not stored');
}

/** The one layout from before an edit that movement closed, for the ride it happened in. */
export interface PreviousLayout {
  rideId: string;
  layout: ScreenLayout;
}

export function rememberPreviousLayout(storage: LayoutStorage, { rideId, layout }: PreviousLayout): void {
  storage.set(PREVIOUS_LAYOUT_STORAGE_KEY, JSON.stringify({ rideId, layout: serializeScreenLayout(layout) }));
}

export function loadPreviousLayout(storage: LayoutStorage): PreviousLayout | null {
  try {
    const stored = JSON.parse(storage.getString(PREVIOUS_LAYOUT_STORAGE_KEY) || 'null') as {
      rideId?: unknown;
      layout?: unknown;
    } | null;
    if (typeof stored?.rideId !== 'string' || typeof stored.layout !== 'string') return null;
    const layout = readScreenLayout(stored.layout);
    return layout ? { rideId: stored.rideId, layout } : null;
  } catch {
    return null;
  }
}

export function forgetPreviousLayout(storage: LayoutStorage): void {
  storage.set(PREVIOUS_LAYOUT_STORAGE_KEY, '');
}
