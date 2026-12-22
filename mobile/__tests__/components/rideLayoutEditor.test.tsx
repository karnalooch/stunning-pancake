/** Layout editor: gestures and buttons change a draft, only "Done" saves it. */
import 'react-native-gesture-handler/jestSetup';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import TestRenderer, { act } from 'react-test-renderer';

let mockWindow = { width: 360, height: 800, scale: 3, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View };
});

import { RideLayoutEditor } from '../../src/components/ride/layoutEditor/RideLayoutEditor';
import { useI18n } from '../../src/i18n/useI18n';
import {
  SCREEN_LAYOUT_STORAGE_KEY,
  createDefaultScreenLayout,
  parseScreenLayout,
  placeFields,
  serializeScreenLayout,
  type ScreenLayout,
} from '../../src/ride/screenLayout';

const onClose = jest.fn();
let stored: string | undefined;
const storage = {
  getString: (_key: string) => stored,
  set: jest.fn((key: string, value: string) => {
    if (key === SCREEN_LAYOUT_STORAGE_KEY) stored = value;
  }),
};

let tree: TestRenderer.ReactTestRenderer;
const element = (rideActive = false) => (
  <RideLayoutEditor rideActive={rideActive} onClose={onClose} storage={storage} />
);
const mount = (rideActive = false) => {
  act(() => {
    tree = TestRenderer.create(element(rideActive));
  });
};

const all = (testID: string) => tree.root.findAllByProps({ testID });
const pressable = (testID: string) => all(testID).find((node) => typeof node.props.onPress === 'function');
const press = (testID: string) => act(() => pressable(testID)!.props.onPress());
const disabled = (testID: string) => all(testID).some((node) => node.props.disabled === true);
const text = () =>
  tree.root
    .findAllByType(Text)
    .map((node) => [node.props.children].flat().filter((c) => typeof c === 'string').join(''))
    .join('|');
const fields = (screen = 0) => {
  const layout: ScreenLayout = parseScreenLayout(stored);
  return layout.screens[screen]!.fields.map((f) => `${f.data}:${f.size}`);
};
const saved = () => {
  press('layout-done');
  return fields();
};
const gesture = (id: string, x: number, y: number, end: (typeof State)[keyof typeof State] = State.END) =>
  act(() => {
    fireGestureHandler(getByGestureTestId(id), [
      { state: State.BEGAN },
      { state: State.ACTIVE, translationX: 0, translationY: 0 },
      { translationX: x, translationY: y },
      { state: end, translationX: x, translationY: y },
    ]);
  });

/** Centres of the default first screen, as the editor places it on a 360 dp phone. */
const centre = (index: number) => {
  const slot = all(`layout-grid`)[0]!;
  const { width } = StyleSheet.flatten(slot.props.style) as { width: number };
  const rect = placeFields(createDefaultScreenLayout().screens[0]!.fields, { width, height: 540 })[index]!;
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
};

beforeEach(() => {
  jest.clearAllMocks();
  stored = undefined;
  mockWindow = { width: 360, height: 800, scale: 3, fontScale: 1 };
  act(() => useI18n.getState().setLocale('pl'));
});
afterEach(() => act(() => tree.unmount()));

describe('gestures', () => {
  it('drags a field to another place', () => {
    mount();
    const from = centre(1);
    const to = centre(2);
    gesture('layout-move-distance', to.x - from.x, to.y - from.y);
    expect(saved()).toEqual(['speed:large', 'time:small', 'distance:small', 'avgSpeed:wide']);
  });

  it('changes nothing when the drag is cancelled', () => {
    mount();
    gesture('layout-move-distance', 200, 300, State.CANCELLED);
    press('layout-done');
    expect(storage.set).not.toHaveBeenCalled();
  });

  it('resizes by the corner, snapping to a size', () => {
    mount();
    gesture('layout-resize-distance', 130, 5);
    expect(saved()).toEqual(['speed:large', 'distance:wide', 'time:small', 'avgSpeed:wide']);
  });

  it('keeps the size when the asked one does not fit', () => {
    mount();
    gesture('layout-resize-distance', 0, 200);
    press('layout-done');
    expect(storage.set).not.toHaveBeenCalled();
  });

  it('swipes between the screens, but not past the last one', () => {
    mount();
    gesture('layout-swipe', -120, 0);
    expect(text()).toContain('Ekran 2 z 2');
    expect(text()).toContain('Tutaj będzie mapa.');
    gesture('layout-swipe', -120, 0);
    expect(text()).toContain('Ekran 2 z 2');
    gesture('layout-swipe', 120, 0);
    expect(text()).toContain('Ekran 1 z 2');
  });
});

describe('the same changes with buttons', () => {
  it('moves and resizes a field', () => {
    mount();
    press('layout-field-distance');
    press('layout-later');
    press('layout-size-wide');
    press('layout-back');
    expect(saved()).toEqual(['speed:large', 'time:small', 'distance:wide', 'avgSpeed:wide']);
  });

  it('moves a field with the screen reader action', () => {
    mount();
    act(() =>
      pressable('layout-field-distance')!.props.onAccessibilityAction({ nativeEvent: { actionName: 'later' } }),
    );
    expect(saved()).toEqual(['speed:large', 'time:small', 'distance:small', 'avgSpeed:wide']);
  });

  it('refuses a size that does not fit and says why', () => {
    mount();
    press('layout-field-time');
    expect(pressable('layout-size-large')).toBeUndefined();
    expect(text()).toContain('Ten rozmiar się nie zmieści.');
  });

  it('adds, fills and removes a field', () => {
    mount();
    press('layout-field-speed');
    press('layout-size-wide');
    press('layout-add-field');
    press('layout-data-clock');
    press('layout-back');
    expect(saved()).toContain('clock:small');
    press('layout-field-clock');
    press('layout-remove-field');
    expect(saved()).not.toContain('clock:small');
  });

  it('adds and removes a screen', () => {
    mount();
    press('layout-add-screen');
    press('layout-add-numbers');
    expect(text()).toContain('Ekran 3 z 3');
    expect(disabled('layout-add-screen')).toBe(true);
    press('layout-remove-screen');
    press('layout-confirm');
    expect(text()).toContain('Ekran 2 z 2');
  });
});

describe('draft', () => {
  it('writes nothing on cancel', () => {
    mount();
    gesture('layout-resize-distance', 130, 0);
    press('layout-cancel');
    expect(storage.set).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('restores the default only after a confirmation, and saves it on done', () => {
    const own = createDefaultScreenLayout();
    own.screens.pop();
    stored = serializeScreenLayout(own);
    mount();
    press('layout-reset');
    press('layout-dismiss');
    expect(text()).toContain('Ekran 1 z 1');
    press('layout-reset');
    press('layout-confirm');
    expect(text()).toContain('Ekran 1 z 2');
    expect(storage.set).not.toHaveBeenCalled();
    press('layout-done');
    expect(parseScreenLayout(stored)).toEqual(createDefaultScreenLayout());
  });

  it('stays open and says so when saving fails', () => {
    mount();
    gesture('layout-resize-distance', 130, 0);
    storage.set.mockImplementationOnce(() => {
      throw new Error('full');
    });
    press('layout-done');
    expect(onClose).not.toHaveBeenCalled();
    expect(text()).toContain('Nie udało się zapisać układu.');
  });
});

describe('where it may open', () => {
  it('closes at once during a ride', () => {
    mount(true);
    expect(tree.toJSON()).toBeNull();
    expect(onClose).toHaveBeenCalled();
  });

  it('closes without saving when a ride starts', () => {
    mount();
    gesture('layout-resize-distance', 130, 0);
    act(() => tree.update(element(true)));
    expect(tree.toJSON()).toBeNull();
    expect(storage.set).not.toHaveBeenCalled();
  });

  it('is not imported anywhere in the app', () => {
    mount();
    const root = join(__dirname, '../../src');
    const users = (readdirSync(root, { recursive: true }) as string[])
      .filter((file) => /\.tsx?$/.test(file) && !file.includes('layoutEditor'))
      .filter((file) => readFileSync(join(root, file), 'utf8').includes('layoutEditor'));
    expect(users).toEqual([]);
  });
});

describe('languages and large text', () => {
  it('speaks English', () => {
    act(() => useI18n.getState().setLocale('en'));
    mount();
    expect(text()).toContain('Screen 1 of 2');
    expect(text()).toContain('Restore default');
    expect(text()).toContain('27.5');
  });

  it('uses short labels and higher fields at 200% text', () => {
    mockWindow = { ...mockWindow, fontScale: 2 };
    mount();
    expect(text()).toContain('Średnia');
    const grid = StyleSheet.flatten(all('layout-grid')[0]!.props.style) as { height: number };
    expect(grid.height).toBeGreaterThan(540);
  });
});
