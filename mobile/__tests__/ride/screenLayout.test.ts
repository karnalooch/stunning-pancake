import {
  GRID_GAP_DP,
  GRID_HEIGHT_BUDGET_DP,
  MIN_LARGE_ROW_HEIGHT_DP,
  MIN_ROW_HEIGHT_DP,
  PREVIOUS_LAYOUT_STORAGE_KEY,
  SCREEN_LAYOUT_STORAGE_KEY,
  addField,
  addScreen,
  createDefaultScreenLayout,
  dropIndex,
  forgetPreviousLayout,
  isValidFields,
  loadPreviousLayout,
  loadScreenLayout,
  minGridHeight,
  moveField,
  parseScreenLayout,
  placeFields,
  rememberPreviousLayout,
  removeField,
  removeScreen,
  resizeField,
  rowsOf,
  saveScreenLayout,
  serializeScreenLayout,
  setFieldData,
  shownScreens,
  sizeForDrag,
  type Field,
  type FieldData,
  type FieldSize,
  type ScreenLayout,
} from '../../src/ride/screenLayout';

const f = (data: FieldData, size: FieldSize = 'small'): Field => ({ data, size });
const one = (...fields: Field[]): ScreenLayout => ({ screens: [{ fields }] });
const names = (layout: ScreenLayout, screen = 0) =>
  layout.screens[screen]!.fields.map((field) => `${field.data}:${field.size}`);
const GRID = { width: 327.6, height: GRID_HEIGHT_BUDGET_DP };

function memoryStorage(initial?: string) {
  const values = new Map<string, string>();
  if (initial !== undefined) values.set(SCREEN_LAYOUT_STORAGE_KEY, initial);
  return {
    values,
    getString: (key: string) => values.get(key),
    set: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}

describe('default layout', () => {
  it('has a numbers screen and a map screen that follow the rules', () => {
    const layout = createDefaultScreenLayout();
    expect(layout.screens).toHaveLength(2);
    expect(layout.screens.every((screen) => isValidFields(screen.fields))).toBe(true);
    expect(names(layout, 1)).toEqual(['map:large', 'speed:small', 'distance:small']);
  });

  it('leaves elevation out until its fix is confirmed on a phone', () => {
    const data = createDefaultScreenLayout().screens.flatMap((s) => s.fields.map((field) => field.data));
    expect(data).not.toContain('elevation');
  });

  it('is a fresh copy every time', () => {
    createDefaultScreenLayout().screens[0]!.fields.pop();
    expect(createDefaultScreenLayout().screens[0]!.fields).toHaveLength(4);
  });
});

describe('grid', () => {
  it('pairs neighbouring small fields only', () => {
    const rows = rowsOf([f('speed'), f('time', 'wide'), f('distance'), f('clock'), f('battery')]);
    expect(rows.map((row) => row.length)).toEqual([1, 1, 2, 1]);
  });

  it.each([
    [[f('speed'), f('time', 'wide'), f('distance'), f('clock'), f('battery')]],
    [[f('speed', 'large'), f('distance'), f('time'), f('avgSpeed'), f('elevation')]],
    [[f('map', 'large'), f('speed', 'large'), f('clock')]],
  ])('places fields inside the grid, above the minimum and without overlap', (fields) => {
    const rects = placeFields(fields, GRID);
    rects.forEach((a, i) => {
      expect(a.x).toBeGreaterThanOrEqual(0);
      expect(a.x + a.width).toBeLessThanOrEqual(GRID.width + 1e-6);
      expect(a.y + a.height).toBeLessThanOrEqual(GRID.height + 1e-6);
      const min = fields[i]!.size === 'large' ? MIN_LARGE_ROW_HEIGHT_DP : MIN_ROW_HEIGHT_DP;
      expect(a.height).toBeGreaterThanOrEqual(min);
      for (const b of rects.slice(i + 1)) {
        const apart =
          a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
        expect(apart).toBe(true);
      }
    });
  });

  it('fills the height, giving a large field three shares', () => {
    const [large, row] = placeFields([f('speed', 'large'), f('time', 'wide')], {
      width: 328,
      height: 800 + GRID_GAP_DP,
    });
    expect(large!.height).toBeCloseTo(600);
    expect(row!.height).toBeCloseTo(200);
  });
});

describe('dragging', () => {
  const fields = [f('speed', 'large'), f('distance'), f('time'), f('avgSpeed'), f('elevation')];

  it('changes only the order', () => {
    const moved = moveField(one(...fields), 0, 1, 3);
    expect(names(moved)).toEqual([
      'speed:large',
      'time:small',
      'avgSpeed:small',
      'distance:small',
      'elevation:small',
    ]);
  });

  it('snaps to the slot under the finger', () => {
    const rects = placeFields(fields, GRID);
    const centre = (i: number) => ({
      x: rects[i]!.x + rects[i]!.width / 2,
      y: rects[i]!.y + rects[i]!.height / 2,
    });
    expect(dropIndex(fields, 1, centre(4), GRID)).toBe(4);
    expect(dropIndex(fields, 1, { x: centre(2).x + 5, y: centre(2).y - 5 }, GRID)).toBe(2);
    expect(dropIndex(fields, 1, centre(1), GRID)).toBe(1);
  });

  it('keeps a finger outside the grid on an existing slot', () => {
    expect(dropIndex(fields, 1, { x: 9999, y: 9999 }, GRID)).toBe(4);
    expect(dropIndex(fields, 4, { x: -9999, y: -9999 }, GRID)).toBe(0);
  });

  it('refuses an order that splits pairs and no longer fits', () => {
    const tight = one(
      f('speed'),
      f('distance'),
      f('time', 'wide'),
      f('avgSpeed'),
      f('elevation'),
      f('clock', 'wide'),
      f('battery', 'wide'),
    );
    expect(isValidFields(tight.screens[0]!.fields)).toBe(true);
    expect(moveField(tight, 0, 2, 1)).toBe(tight);
    expect(dropIndex(tight.screens[0]!.fields, 2, { x: 0, y: 0 }, GRID)).not.toBe(1);
  });

  it('ignores indexes outside the list', () => {
    const layout = one(...fields);
    expect(moveField(layout, 0, 0, 9)).toBe(layout);
    expect(moveField(layout, 3, 0, 1)).toBe(layout);
  });
});

describe('resizing', () => {
  it('allows two large fields', () => {
    const layout = one(f('speed', 'large'), f('distance'));
    expect(names(resizeField(layout, 0, 1, 'large'))).toEqual(['speed:large', 'distance:large']);
  });

  it('refuses a size that does not fit and removes nothing', () => {
    const layout = createDefaultScreenLayout();
    expect(resizeField(layout, 0, 2, 'large')).toBe(layout);
  });

  it('keeps every screen within the height budget', () => {
    const layout = one(f('speed', 'large'), f('map', 'large'));
    const full = addField(layout, 0, f('time'));
    expect(minGridHeight(full.screens[0]!.fields)).toBeLessThanOrEqual(GRID_HEIGHT_BUDGET_DP);
    expect(addField(full, 0, f('clock', 'wide'))).toBe(full);
  });

  it('keeps the map large', () => {
    const layout = createDefaultScreenLayout();
    expect(resizeField(layout, 1, 0, 'small')).toBe(layout);
    expect(addField(one(f('speed')), 0, f('map', 'wide')).screens[0]!.fields).toHaveLength(1);
  });
});

describe('resizing by finger', () => {
  it.each<[FieldSize, number, number, FieldSize]>([
    ['small', 0, 0, 'small'],
    ['small', 90, 10, 'wide'],
    ['small', 0, 60, 'large'],
    ['wide', -90, 0, 'small'],
    ['wide', 0, 60, 'large'],
    ['large', -90, 0, 'large'],
    ['large', 0, -60, 'wide'],
    ['large', -90, -60, 'small'],
  ])('%s dragged by %d, %d snaps to %s', (from, x, y, to) => {
    expect(sizeForDrag(from, { x, y }, 328)).toBe(to);
  });
});

describe('field data', () => {
  it('swaps data that is already on the screen, sizes stay in place', () => {
    const layout = one(f('speed', 'wide'), f('time'));
    expect(names(setFieldData(layout, 0, 0, 'time'))).toEqual(['time:wide', 'speed:small']);
  });

  it('moves the map together with its size', () => {
    const layout = createDefaultScreenLayout();
    expect(names(setFieldData(layout, 1, 1, 'map'), 1)).toEqual([
      'speed:small',
      'map:large',
      'distance:small',
    ]);
  });

  it('makes a new map large, or refuses when it does not fit', () => {
    expect(names(setFieldData(one(f('speed')), 0, 0, 'map'))).toEqual(['map:large']);
    const layout = createDefaultScreenLayout();
    expect(setFieldData(layout, 0, 2, 'map')).toBe(layout);
  });

  it('never repeats data on one screen', () => {
    const layout = one(f('speed'));
    expect(addField(layout, 0, f('speed'))).toBe(layout);
  });
});

describe('fields and screens', () => {
  it('removes a field but never the last one', () => {
    const layout = one(f('speed'), f('time'));
    const single = removeField(layout, 0, 0);
    expect(names(single)).toEqual(['time:small']);
    expect(removeField(single, 0, 0)).toBe(single);
  });

  it('holds from one to three screens', () => {
    const three = addScreen(createDefaultScreenLayout(), 'numbers', true);
    expect(three.screens).toHaveLength(3);
    expect(addScreen(three, 'map', true)).toBe(three);
    const single = removeScreen(removeScreen(three, 0, true), 0, true);
    expect(single.screens).toHaveLength(1);
    expect(removeScreen(single, 0, true)).toBe(single);
  });
});

describe('a version without a map', () => {
  const layout = createDefaultScreenLayout();
  const first = layout.screens[0]!;

  it('leaves out the untouched default second screen and keeps it stored', () => {
    expect(shownScreens(layout, false)).toEqual([first]);
    expect(layout).toEqual(createDefaultScreenLayout());
    expect(shownScreens(layout, true)).toEqual(layout.screens);
    expect(shownScreens(parseScreenLayout(serializeScreenLayout(layout)), false)).toEqual([first]);
  });

  it('keeps it when the first screen changes', () => {
    const changed = moveField(layout, 0, 0, 1);
    expect(shownScreens(changed, false)).toEqual([changed.screens[0]]);
    expect(shownScreens(changed, true)).toEqual([changed.screens[0], layout.screens[1]]);
  });

  it('always shows screens arranged by the rider', () => {
    const arranged = [
      moveField(layout, 1, 1, 2),
      removeField(layout, 1, 0),
      addScreen(layout, 'numbers', true),
      one(f('map', 'large'), f('speed'), f('distance')),
      { screens: [first, first] },
    ];
    for (const own of arranged) expect(shownScreens(own, false)).toEqual(own.screens);
  });

  it("puts the rider's own second screen in the place of the hidden one", () => {
    const own = addScreen(layout, 'numbers', false);
    expect(own.screens).toEqual([first, first]);
    expect(shownScreens(own, false)).toHaveLength(2);
    expect(addScreen(own, 'numbers', false).screens).toHaveLength(3);
    expect(addScreen(layout, 'numbers', true).screens).toEqual([...layout.screens, first]);
    // Taken away again, it gives the place back; with a map in the app nothing is hidden to come back.
    const two = addScreen(own, 'numbers', false);
    expect(removeScreen(two, 2, false)).toEqual(own);
    expect(removeScreen(own, 1, false)).toEqual(layout);
    expect(removeScreen(own, 1, true).screens).toHaveLength(1);
  });
});

describe('stored layout', () => {
  it('survives a save and load', () => {
    const storage = memoryStorage();
    const layout = moveField(addScreen(createDefaultScreenLayout(), 'map', true), 0, 1, 2);
    saveScreenLayout(storage, layout);
    expect(loadScreenLayout(storage)).toEqual(layout);
    expect(JSON.parse(storage.values.get(SCREEN_LAYOUT_STORAGE_KEY)!).version).toBe(1);
  });

  const stored = (screens: unknown, version: unknown = 1) => JSON.stringify({ version, screens });
  it.each<[string, string | undefined]>([
    ['nothing stored', undefined],
    ['broken JSON', '{"version":1,'],
    ['null', 'null'],
    ['another version', stored([{ fields: [f('speed')] }], 2)],
    ['no screens', stored([])],
    ['four screens', stored(Array(4).fill({ fields: [f('speed')] }))],
    ['a null screen', stored([null])],
    ['an empty screen', stored([{ fields: [] }])],
    ['unknown data', stored([{ fields: [{ data: 'hr', size: 'small' }] }])],
    ['unknown size', stored([{ fields: [{ data: 'speed', size: 'huge' }] }])],
    ['repeated data', stored([{ fields: [f('speed'), f('speed')] }])],
    ['a small map', stored([{ fields: [f('map')] }])],
    ['too high', stored([{ fields: [f('speed', 'large'), f('time', 'large'), f('map', 'large'), f('clock')] }])],
  ])('falls back to the default: %s', (_name, raw) => {
    expect(parseScreenLayout(raw)).toEqual(createDefaultScreenLayout());
  });

  it('drops unknown properties', () => {
    const raw = stored([{ fields: [{ ...f('speed'), x: 5 }], extra: true }]);
    expect(parseScreenLayout(raw)).toEqual(one(f('speed')));
  });

  it('does not overwrite what it cannot read', () => {
    const newer = stored([], 2);
    const storage = memoryStorage(newer);
    loadScreenLayout(storage);
    expect(storage.values.get(SCREEN_LAYOUT_STORAGE_KEY)).toBe(newer);
  });

  it('survives a storage that throws', () => {
    const storage = {
      getString: () => {
        throw new Error('storage');
      },
      set: () => {},
    };
    expect(loadScreenLayout(storage)).toEqual(createDefaultScreenLayout());
  });

  it('keeps one previous layout until it is forgotten', () => {
    const storage = memoryStorage();
    const first = createDefaultScreenLayout();
    rememberPreviousLayout(storage, { rideId: 'a', layout: one(f('speed')) });
    rememberPreviousLayout(storage, { rideId: 'b', layout: first });
    expect(loadPreviousLayout(storage)).toEqual({ rideId: 'b', layout: first });
    forgetPreviousLayout(storage);
    expect(loadPreviousLayout(storage)).toBeNull();
  });

  it.each(['{', 'null', '{"rideId":"a","layout":"{}"}', '{"layout":"x"}'])(
    'offers no previous layout from damaged text %s',
    (raw) => {
      const storage = memoryStorage();
      storage.values.set(PREVIOUS_LAYOUT_STORAGE_KEY, raw);
      expect(loadPreviousLayout(storage)).toBeNull();
    },
  );

  it('does not report a write that was dropped as saved', () => {
    const storage = { getString: () => undefined, set: () => {} };
    expect(() => saveScreenLayout(storage, createDefaultScreenLayout())).toThrow();
  });

  it('serialises only the version and the screens', () => {
    expect(Object.keys(JSON.parse(serializeScreenLayout(createDefaultScreenLayout())))).toEqual([
      'version',
      'screens',
    ]);
  });
});
