/** Layout editor: gestures and buttons change a draft, only "Done" saves it. */
import 'react-native-gesture-handler/jestSetup';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import React from 'react';
import { AccessibilityInfo, BackHandler, StyleSheet, Text } from 'react-native';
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

import {
  NOTICE_MS,
  RideLayoutEditor,
  type RideStillness,
} from '../../src/components/ride/layoutEditor/RideLayoutEditor';
import { useI18n } from '../../src/i18n/useI18n';
import {
  PREVIOUS_LAYOUT_STORAGE_KEY,
  SCREEN_LAYOUT_STORAGE_KEY,
  createDefaultScreenLayout,
  parseScreenLayout,
  placeFields,
  serializeScreenLayout,
  type ScreenLayout,
} from '../../src/ride/screenLayout';

const onClose = jest.fn();
let stored: string | undefined;
let before: string | undefined;
const write = (key: string, value: string) => {
  if (key === SCREEN_LAYOUT_STORAGE_KEY) stored = value;
  if (key === PREVIOUS_LAYOUT_STORAGE_KEY) before = value;
};
const storage = {
  getString: (key: string) => (key === SCREEN_LAYOUT_STORAGE_KEY ? stored : before),
  set: jest.fn(write),
};
let rideId: string | null = 'ride-1';

let tree: TestRenderer.ReactTestRenderer;
const element = (ride: RideStillness = 'none') => (
  <RideLayoutEditor ride={ride} rideId={rideId} onClose={onClose} storage={storage} />
);
const mount = (ride: RideStillness = 'none') => {
  act(() => {
    tree = TestRenderer.create(element(ride));
  });
};
/** Waits also for the save that movement starts. */
const become = (ride: RideStillness) => act(async () => tree.update(element(ride)));
/** What a screen reader gets from a control: its name and state. */
const heard = (testID: string) => {
  const node = all(testID).find((n) => n.props.accessibilityLabel && n.props.accessibilityState)!;
  const { accessibilityRole: role, accessibilityLabel: label, accessibilityState: state } = node.props;
  return { role, label, state };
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

/** The system "Back": the newest listener answers. */
let back: () => unknown;
beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, listener) => {
    back = () => listener();
    return { remove: jest.fn() };
  });
  stored = undefined;
  before = undefined;
  rideId = 'ride-1';
  storage.set.mockImplementation(write);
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

  it.each([
    [20, 10, 'small'],
    [300, 20, 'wide'],
    [300, 900, 'small'],
    [-300, -300, 'small'],
  ])('snaps a corner dragged by %d, %d to one of the three sizes', (x, y, size) => {
    mount();
    gesture('layout-resize-distance', x, y);
    press('layout-done');
    const layout = parseScreenLayout(stored);
    expect(layout.screens[0]!.fields.find((f) => f.data === 'distance')!.size).toBe(size);
  });

  it('has no swiping between screens while editing', () => {
    mount();
    expect(() => getByGestureTestId('layout-swipe')).toThrow();
  });

  it('changes the screen with the arrows, not past the ends', () => {
    mount();
    expect(disabled('layout-previous')).toBe(true);
    press('layout-next');
    expect(text()).toContain('Ekran 2 z 2');
    expect(text()).toContain('Tutaj będzie mapa.');
    expect(disabled('layout-next')).toBe(true);
    press('layout-previous');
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

  it('opens the field panel from the screen reader to choose a size', () => {
    mount();
    act(() =>
      pressable('layout-field-distance')!.props.onAccessibilityAction({ nativeEvent: { actionName: 'resize' } }),
    );
    press('layout-size-wide');
    press('layout-back');
    expect(saved()).toContain('distance:wide');
  });

  it('refuses a size that does not fit and says why', () => {
    mount();
    press('layout-field-time');
    expect(heard('layout-size-large')).toEqual({
      role: 'radio',
      label: 'Duże, Ten rozmiar się nie zmieści. Najpierw usuń inne pole.',
      state: { checked: false, selected: false, disabled: true },
    });
    press('layout-size-large');
    press('layout-back');
    press('layout-done');
    expect(storage.set).not.toHaveBeenCalled();
  });

  it('reads the current size and data as the one chosen', () => {
    mount();
    press('layout-field-time');
    expect(heard('layout-size-small')).toEqual({
      role: 'radio',
      label: 'Małe',
      state: { checked: true, selected: true, disabled: false },
    });
    expect(heard('layout-size-wide').state).toEqual({ checked: false, selected: false, disabled: false });
    expect(heard('layout-data-time')).toEqual({
      role: 'radio',
      label: 'Czas jazdy, 01:24:36',
      state: { checked: true, selected: true, disabled: false },
    });
    expect(heard('layout-data-clock').state.selected).toBe(false);
  });

  it('says that the map is only large, not that there is no room', () => {
    mount();
    press('layout-next');
    press('layout-field-map');
    for (const size of ['small', 'wide']) {
      expect(heard(`layout-size-${size}`).label).toContain('Mapa może być tylko duża.');
      expect(heard(`layout-size-${size}`).state.disabled).toBe(true);
    }
    expect(text()).not.toContain('Ten rozmiar się nie zmieści.');
  });

  it('says why the map cannot take the distance field and why nothing can be added', () => {
    mount();
    press('layout-field-distance');
    const map = heard('layout-data-map');
    expect(map.label).toBe('Mapa, tylko duże, Mapa jest tylko duża i się nie zmieści. Najpierw usuń inne pole.');
    expect(map.state.disabled).toBe(true);
    press('layout-size-wide');
    const reason = 'Nie ma miejsca na kolejne pole. Najpierw usuń inne.';
    expect(disabled('layout-add-field')).toBe(true);
    expect(all('layout-add-field').some((n) => n.props.accessibilityHint === reason)).toBe(true);
    expect(text()).toContain(reason);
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
  const leave = {
    cancel: () => press('layout-cancel'),
    'system back': () => act(() => void back()),
  };
  const ways = Object.keys(leave) as (keyof typeof leave)[];

  it.each(ways)('closes at once on %s when nothing changed', (way) => {
    mount();
    leave[way]();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(storage.set).not.toHaveBeenCalled();
  });

  it.each(ways)('asks before %s drops changes', (way) => {
    mount();
    gesture('layout-resize-distance', 130, 0);
    leave[way]();
    expect(text()).toContain('Odrzucić zmiany?');
    expect(onClose).not.toHaveBeenCalled();
    press('layout-dismiss');
    expect(text()).toContain('Ekran 1 z 2');
    leave[way]();
    press('layout-confirm');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(storage.set).not.toHaveBeenCalled();
  });

  it('goes back to the editor on system back while asking', () => {
    mount();
    gesture('layout-resize-distance', 130, 0);
    leave['system back']();
    leave['system back']();
    expect(text()).toContain('Ekran 1 z 2');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('does not ask after a change that was taken back', () => {
    mount();
    press('layout-field-distance');
    press('layout-later');
    press('layout-earlier');
    press('layout-back');
    press('layout-cancel');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps the last saved layout when the app is killed while editing', () => {
    stored = serializeScreenLayout(createDefaultScreenLayout());
    const before = stored;
    mount();
    gesture('layout-resize-distance', 130, 0);
    // Killed: the draft is only in memory. The next start reads what was saved.
    act(() => tree.unmount());
    mount();
    expect(stored).toBe(before);
    expect(parseScreenLayout(stored)).toEqual(createDefaultScreenLayout());
  });

  it('writes the layout and nothing else', () => {
    mount();
    gesture('layout-resize-distance', 130, 0);
    press('layout-done');
    expect(storage.set.mock.calls.map(([key]) => key)).toEqual([SCREEN_LAYOUT_STORAGE_KEY]);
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

describe('riding, pause and standing', () => {
  const announce = jest.fn();
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(announce);
  });
  afterEach(() => {
    jest.useRealTimers();
  });
  const wait = (ms: number) => act(() => void jest.advanceTimersByTime(ms));

  it.each<RideStillness>(['none', 'paused', 'standing'])('stays open for editing: %s', (ride) => {
    mount(ride);
    wait(NOTICE_MS * 2);
    expect(all('layout-editor').length).toBeGreaterThan(0);
    expect(all('layout-notice')).toHaveLength(0);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('does not open while moving and says when it can', () => {
    mount('moving');
    expect(all('layout-editor')).toHaveLength(0);
    expect(all('layout-restore-previous')).toHaveLength(0);
    expect(text()).toBe('Układ zmienisz na postoju albo na pauzie.');
    expect(announce).toHaveBeenCalledWith('Układ zmienisz na postoju albo na pauzie.');
    wait(NOTICE_MS);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(storage.set).not.toHaveBeenCalled();
  });

  it('saves the changes, says so and then closes when the pause ends', async () => {
    mount('paused');
    gesture('layout-resize-distance', 130, 0);
    await become('moving');
    const message = 'Ruszasz. Edycja zamknięta, zmiany są zapisane.';
    expect(all('layout-editor')).toHaveLength(0);
    expect(text()).toBe(message);
    expect(announce).toHaveBeenCalledWith(message);
    expect(fields()).toContain('distance:wide');
    expect(onClose).not.toHaveBeenCalled();
    // Stopping again does not reopen it, and the message keeps its time.
    await become('standing');
    expect(text()).toBe(message);
    wait(NOTICE_MS);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  const closed = 'Ruszasz. Edycja zamknięta.';
  const notSaved = 'Ruszasz. Edycja zamknięta. Nie udało się zapisać układu.';

  it('drops a field still held by the finger, also when the finger lifts later', async () => {
    mount('paused');
    const held = getByGestureTestId('layout-resize-distance') as unknown as {
      handlers: {
        onUpdate: (e: object) => void;
        onEnd: (e: object, success: boolean) => void;
      };
    };
    const pull = { translationX: 130, translationY: 0 };
    act(() => held.handlers.onUpdate(pull));
    act(() => tree.update(element('moving')));
    // The finger lifts after the ride has started moving.
    act(() => held.handlers.onEnd(pull, true));
    await act(async () => undefined);
    expect(text()).toBe(closed);
    expect(storage.set).not.toHaveBeenCalled();
  });

  it.each([
    ['the field panel', () => press('layout-field-distance')],
    ['an unconfirmed screen removal', () => press('layout-remove-screen')],
    ['an unconfirmed reset', () => press('layout-reset')],
  ])('closes %s without effect', async (_name, open) => {
    mount('paused');
    gesture('layout-resize-distance', 130, 0);
    open();
    await become('moving');
    expect(text()).toBe('Ruszasz. Edycja zamknięta, zmiany są zapisane.');
    const layout = parseScreenLayout(stored);
    expect(layout.screens).toHaveLength(2);
    expect(fields()).toEqual(['speed:large', 'distance:wide', 'time:small', 'avgSpeed:wide']);
  });

  it('says only that editing closed when nothing changed', async () => {
    mount('paused');
    press('layout-remove-screen');
    await become('moving');
    expect(text()).toBe(closed);
    expect(storage.set).not.toHaveBeenCalled();
  });

  it.each<[string, () => void]>([
    ['the storage throws', () => storage.set.mockImplementation(() => {
      throw new Error('full');
    })],
    ['the storage drops the write', () => storage.set.mockImplementation(() => undefined)],
  ])('keeps the layout and claims no save when %s', async (_name, broken) => {
    stored = serializeScreenLayout(createDefaultScreenLayout());
    const kept = stored;
    mount('standing');
    gesture('layout-resize-distance', 130, 0);
    broken();
    await become('moving');
    expect(text()).toBe(notSaved);
    expect(stored).toBe(kept);
    expect(before).toBeUndefined();
    // Only the layout was tried: nothing else of the ride is written.
    expect(storage.set.mock.calls.map(([key]) => key)).toEqual([SCREEN_LAYOUT_STORAGE_KEY]);
  });
});

describe('the way back after movement closed the editor', () => {
  const interrupted = async () => {
    mount('paused');
    gesture('layout-resize-distance', 130, 0);
    await act(async () => tree.update(element('moving')));
    act(() => tree.unmount());
  };
  const offered = () => all('layout-restore-previous').length > 0;

  it.each<RideStillness>(['paused', 'standing'])('brings the layout back at the next stop: %s', async (ride) => {
    await interrupted();
    mount(ride);
    press('layout-restore-previous');
    expect(offered()).toBe(false);
    press('layout-done');
    expect(parseScreenLayout(stored)).toEqual(createDefaultScreenLayout());
  });

  it('is gone after "Done", also unused', async () => {
    await interrupted();
    mount('paused');
    expect(offered()).toBe(true);
    press('layout-done');
    act(() => tree.unmount());
    mount('paused');
    expect(offered()).toBe(false);
    expect(fields()).toContain('distance:wide');
  });

  it('is still there when the restore was not confirmed', async () => {
    await interrupted();
    mount('paused');
    press('layout-restore-previous');
    press('layout-cancel');
    press('layout-confirm');
    act(() => tree.unmount());
    mount('paused');
    expect(offered()).toBe(true);
  });

  it.each<[string, string | null]>([
    ['after the ride', null],
    ['in another ride', 'ride-2'],
  ])('is gone %s', async (_name, next) => {
    await interrupted();
    rideId = next;
    mount(next ? 'paused' : 'none');
    expect(offered()).toBe(false);
  });

  it('disappears when the ride ends while the editor is open', async () => {
    await interrupted();
    mount('paused');
    rideId = null;
    act(() => tree.update(element('none')));
    expect(offered()).toBe(false);
  });
});

describe('the corner inside the scrolled view', () => {
  it('makes the scrolling wait for the pull', () => {
    mount();
    const { config } = getByGestureTestId('layout-resize-distance') as unknown as {
      config: { blocksHandlers?: unknown[] };
    };
    expect(config.blocksHandlers).toHaveLength(1);
    expect(all('layout-scroll').length).toBeGreaterThan(0);
  });
});

describe('where it may open', () => {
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
