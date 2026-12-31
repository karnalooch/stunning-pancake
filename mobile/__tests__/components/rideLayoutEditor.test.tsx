/** Layout editor: gestures and buttons change a draft, only "Done" saves it. */
import 'react-native-gesture-handler/jestSetup';
import React from 'react';
import { BackHandler, Image, StyleSheet, Text } from 'react-native';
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
let mockMapInApp = true;
jest.mock('../../src/ride/rideViews', () => ({
  get RIDE_MAP_ENABLED() {
    return mockMapInApp;
  },
}));
jest.mock('../../src/hooks/useBatteryPct', () => ({ useBatteryPct: () => 76 }));

import type { RideReading } from '../../src/components/ride/alpine/rideReading';
import {
  RideLayoutEditor,
  type RideStillness,
} from '../../src/components/ride/layoutEditor/RideLayoutEditor';
import { DRAWN_PADDING } from '../../src/components/ride/grid/fieldSizes';
import { useI18n } from '../../src/i18n/useI18n';
import {
  PREVIOUS_LAYOUT_STORAGE_KEY,
  SCREEN_LAYOUT_STORAGE_KEY,
  createDefaultScreenLayout,
  parseScreenLayout,
  placeFields,
  serializeScreenLayout,
  type Field,
  type ScreenLayout,
} from '../../src/ride/screenLayout';
import { getAppStorage } from '../../src/bootstrap/storage';
import { accountStorage } from '../../src/services/accountKeys';
import { setActiveGpsOwner } from '../../src/services/gpsOwner';
import { ALPINE_DAY, ALPINE_DAY_COMPONENT, ALPINE_NIGHT_RIDE } from '../../src/theme/alpineIvory';
import { ALPINE_NIGHT_ACTION_SHADOW } from '../../src/theme/alpineIvoryParts';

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
const onError = jest.fn();
const READING: RideReading = {
  measuring: false,
  measured: true,
  elapsedS: 5076,
  speed: '27,5',
  speedSpoken: '27,5 km/h',
  distance: '32,4',
  average: '23,1',
  noAverage: false,
};
let look: Partial<React.ComponentProps<typeof RideLayoutEditor>>;

let tree: TestRenderer.ReactTestRenderer;
const element = (ride: RideStillness = 'none') => (
  <RideLayoutEditor
    ride={ride}
    rideId={rideId}
    reading={READING}
    elevationGainM={184}
    onClose={onClose}
    onError={onError}
    storage={storage}
    {...look}
  />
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
/** With an event, as a finger does: it must not be taken for a message. */
const press = (testID: string) => act(() => pressable(testID)!.props.onPress({ nativeEvent: {} }));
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
  look = {};
  mockMapInApp = true;
  storage.set.mockImplementation(write);
  mockWindow = { width: 360, height: 800, scale: 3, fontScale: 1 };
  act(() => useI18n.getState().setLocale('pl'));
});
afterEach(() => {
  act(() => tree.unmount());
  if (!failing) expect(onError).not.toHaveBeenCalled();
  failing = false;
});
/** Set by a test that breaks something on purpose. */
let failing = false;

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
    mount('paused');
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
    expect(onClose.mock.calls).toEqual([[]]);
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
    expect(onClose.mock.calls).toEqual([[]]);
    expect(storage.set).not.toHaveBeenCalled();
  });

  it('leaves the system back alone while another screen covers it', () => {
    look = { shown: false };
    mount();
    expect(BackHandler.addEventListener).not.toHaveBeenCalled();
    look = {};
    act(() => tree.update(element()));
    expect(BackHandler.addEventListener).toHaveBeenCalled();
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
  const message = 'Ruszasz. Edycja zamknięta, zmiany są zapisane.';
  it.each<RideStillness>(['none', 'paused', 'standing'])('stays open for editing: %s', (ride) => {
    mount(ride);
    expect(all('layout-editor').length).toBeGreaterThan(0);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('does not open while moving and says when it can', async () => {
    mount('moving');
    expect(tree.toJSON()).toBeNull();
    await act(async () => undefined);
    expect(onClose.mock.calls).toEqual([['Układ zmienisz na postoju albo na pauzie.']]);
    expect(storage.set).not.toHaveBeenCalled();
  });

  it('saves the changes, says so and then closes when the pause ends', async () => {
    mount('paused');
    gesture('layout-resize-distance', 130, 0);
    // The message comes after the save, so the ride screen reads the new layout.
    onClose.mockImplementationOnce(() => expect(fields()).toContain('distance:wide'));
    await become('moving');
    expect(tree.toJSON()).toBeNull();
    expect(onClose.mock.calls).toEqual([[message]]);
    // Stopping again does not reopen it.
    await become('standing');
    expect(tree.toJSON()).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('taken off the screen, as STOP does: nothing is asked or saved', () => {
    mount('paused');
    gesture('layout-resize-distance', 130, 0);
    act(() => tree.unmount());
    expect(storage.set).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    mount('paused');
  });

  it('taken off just after the movement: the finished changes are saved, the host hears nothing', async () => {
    mount('paused');
    gesture('layout-resize-distance', 130, 0);
    act(() => tree.update(element('moving')));
    act(() => tree.unmount());
    await act(async () => undefined);
    expect(fields()).toContain('distance:wide');
    expect(onClose).not.toHaveBeenCalled();
    mount('paused');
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
    expect(onClose).toHaveBeenCalledWith(closed);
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
    expect(onClose).toHaveBeenCalledWith(message);
    const layout = parseScreenLayout(stored);
    expect(layout.screens).toHaveLength(2);
    expect(fields()).toEqual(['speed:large', 'distance:wide', 'time:small', 'avgSpeed:wide']);
  });

  it('says only that editing closed when nothing changed', async () => {
    mount('paused');
    press('layout-remove-screen');
    await become('moving');
    expect(onClose).toHaveBeenCalledWith(closed);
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
    expect(onClose).toHaveBeenCalledWith(notSaved);
    expect(stored).toBe(kept);
    expect(before).toBeUndefined();
    // Only the layout was tried: nothing else of the ride is written.
    expect(storage.set.mock.calls.map(([key]) => key)).toEqual([SCREEN_LAYOUT_STORAGE_KEY]);
  });
});

describe('the account changes with the editor open (#471)', () => {
  const layoutOf = (account: number) => {
    setActiveGpsOwner(account);
    return accountStorage(getAppStorage(), account).getString(SCREEN_LAYOUT_STORAGE_KEY);
  };
  const own = serializeScreenLayout({ screens: [{ fields: [{ data: 'clock', size: 'large' }] }] });
  beforeEach(() => {
    look = { storage: undefined }; // the one of the app
    setActiveGpsOwner(2);
    accountStorage(getAppStorage(), 2).set(SCREEN_LAYOUT_STORAGE_KEY, own);
    setActiveGpsOwner(1);
  });
  afterEach(() => setActiveGpsOwner(null));

  it.each([['another one signs in', 2, ['clock']], ['the session expires', null, ['speed', 'distance', 'time', 'avgSpeed']]])(
    '%s: the draft is gone, the editor shows what that account has, and "Done" writes nothing',
    (_name, next, shows) => {
      mount();
      const drawn = () => ['speed', 'distance', 'time', 'avgSpeed', 'clock', 'battery'].filter((data) => all(`layout-field-${data}`).length > 0);
      press('layout-field-distance');
      press('layout-remove-field');
      expect(drawn()).toEqual(['speed', 'time', 'avgSpeed']);
      act(() => setActiveGpsOwner(next));
      expect(drawn()).toEqual(shows);
      press('layout-done');
      expect(onClose).toHaveBeenCalledTimes(1);
      expect([layoutOf(1), layoutOf(2)]).toEqual([undefined, own]);
    },
  );

  it('the account comes back: its draft does not', () => {
    mount();
    gesture('layout-resize-distance', 130, 0);
    act(() => setActiveGpsOwner(2));
    act(() => setActiveGpsOwner(1));
    press('layout-done');
    expect([layoutOf(1), layoutOf(2)]).toEqual([undefined, own]);
  });

  it('movement right after the change: nothing of the draft is saved for anyone and no save is claimed', async () => {
    mount('standing');
    gesture('layout-resize-distance', 130, 0);
    act(() => setActiveGpsOwner(2));
    await become('moving');
    expect(onClose.mock.calls).toEqual([['Ruszasz. Edycja zamknięta.']]);
    expect([layoutOf(1), layoutOf(2)]).toEqual([undefined, own]);
  });

  it('a save already on its way when the account changes does not reach the next one', async () => {
    mount('standing');
    gesture('layout-resize-distance', 130, 0);
    await act(async () => {
      tree.update(element('moving'));
      setActiveGpsOwner(2);
    });
    expect(layoutOf(2)).toBe(own);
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

  it('never offers the layout that was just taken back, when the ride moves again', async () => {
    await interrupted();
    mount('paused');
    press('layout-restore-previous');
    await become('moving');
    expect(onClose).toHaveBeenLastCalledWith('Ruszasz. Edycja zamknięta, zmiany są zapisane.');
    expect(parseScreenLayout(stored)).toEqual(createDefaultScreenLayout());
    act(() => tree.unmount());
    mount('paused');
    expect(offered()).toBe(false);
  });

  it('leads to the layout brought back, when it was changed again before the ride moved', async () => {
    await interrupted();
    mount('paused');
    press('layout-restore-previous');
    await act(async () => undefined); // the gestures get the new layout
    gesture('layout-move-distance', centre(2).x - centre(1).x, 0);
    await become('moving');
    expect(fields()).toEqual(['speed:large', 'time:small', 'distance:small', 'avgSpeed:wide']);
    act(() => tree.unmount());
    mount('paused');
    press('layout-restore-previous');
    expect(saved()).toEqual(['speed:large', 'distance:small', 'time:small', 'avgSpeed:wide']);
  });

  it('still leads back when the layout brought back could not be saved', async () => {
    await interrupted();
    mount('paused');
    press('layout-restore-previous');
    storage.set.mockImplementation(() => undefined);
    await become('moving');
    storage.set.mockImplementation(write);
    act(() => tree.unmount());
    mount('paused');
    expect(offered()).toBe(true);
  });

  it('does not lead further back than this edit when the number of the ride is not known', async () => {
    await interrupted();
    rideId = null;
    mount('paused');
    gesture('layout-resize-time', 130, 0);
    await become('moving');
    act(() => tree.unmount());
    rideId = 'ride-1';
    mount('paused');
    expect(offered()).toBe(false);
  });

  it('is kept for the ride that began during the edit: its number comes together with the movement', async () => {
    rideId = null;
    mount('none');
    gesture('layout-resize-distance', 130, 0);
    rideId = 'ride-9';
    await become('moving');
    act(() => tree.unmount());
    mount('paused');
    press('layout-restore-previous');
    press('layout-done');
    expect(parseScreenLayout(stored)).toEqual(createDefaultScreenLayout());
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

describe('"Cancel" and "Done"', () => {
  const host = (testID: string) => all(testID).find((node) => typeof node.type === 'string')!;
  const within = (testID: string, outer: string) => host(outer).findAllByProps({ testID }).length > 0;

  it.each([false, true])('stand in one row above the fields and do not scroll away at 200%% text; on the ride screen: %s', (embedded) => {
    mockWindow = { ...mockWindow, fontScale: 2 };
    look = { embedded };
    mount('paused');
    const [bar, scroll] = [host('layout-bar'), all('layout-scroll')[0]!];
    const order = tree.root.findAll((node) => node === bar || node === scroll);
    expect(order[0]).toBe(bar);
    for (const button of ['layout-cancel', 'layout-done']) {
      expect(within(button, 'layout-bar')).toBe(true);
      expect(scroll.findAllByProps({ testID: button })).toHaveLength(0);
      expect(StyleSheet.flatten(host(button).props.style)).toMatchObject({ flex: 1, minHeight: 48 });
    }
    expect(StyleSheet.flatten(bar.props.style)).toMatchObject({ flexDirection: 'row' });
  });
});

describe('languages and large text', () => {
  it('speaks English', () => {
    act(() => useI18n.getState().setLocale('en'));
    look = { reading: { ...READING, speed: '27.5' } };
    mount('paused');
    expect(text()).toContain('Screen 1 of 2');
    expect(text()).toContain('Restore default');
    expect(text()).toContain('27.5');
  });

  it('uses short labels and higher fields at 200% text', () => {
    mockWindow = { ...mockWindow, fontScale: 2 };
    mount();
    expect(text().split('|')).toContain('Czas');
    const grid = StyleSheet.flatten(all('layout-grid')[0]!.props.style) as { height: number };
    expect(grid.height).toBeGreaterThan(540);
  });
});

const small = (...data: Field['data'][]): Field[] => data.map((d) => ({ data: d, size: 'small' }));
const store = (...screens: Field[][]) =>
  (stored = serializeScreenLayout({ screens: screens.map((own) => ({ fields: own })) }));
const name = (data: string) => pressable(`layout-field-${data}`)!.props.accessibilityLabel as string;

describe('values', () => {
  const ALL = small('speed', 'distance', 'time', 'avgSpeed', 'elevation', 'clock', 'battery');
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date(2026, 11, 24, 14, 32) });
    store(ALL);
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('shows what the ride screen shows, also in the list of data', () => {
    mount('paused');
    expect(ALL.map(({ data }) => name(data))).toEqual([
      'Prędkość, 27,5 km/h, Małe',
      'Dystans, 32,4 km, Małe',
      'Czas jazdy, 01:24:36, Małe',
      'Śr. prędkość, 23,1 km/h, Małe',
      'Przewyższenie, 184 m, Małe',
      'Godzina, 14:32, Małe',
      'Bateria, 76 %, Małe',
    ]);
    press('layout-field-speed');
    expect(heard('layout-data-distance').label).toBe('Dystans, 32,4 km');
    expect(heard('layout-data-clock').label).toBe('Godzina, 14:32');
  });

  it.each([['no reading', null], ['one left from another ride', READING]])(
    'has dashes before the start: %s',
    (_name, reading) => {
      look = { reading };
      mount('none');
      expect(name('speed')).toBe('Prędkość, Brak pomiaru, Małe');
      expect(name('time')).toBe('Czas jazdy, Brak pomiaru, Małe');
      for (const value of ['27,5', '32,4', '01:24', '23,1', '184', '00:00']) expect(text()).not.toContain(value);
      expect(text().split('|').filter((one) => one.startsWith('—'))).toHaveLength(5);
      // The phone knows these two without a ride.
      expect(name('clock')).toBe('Godzina, 14:32, Małe');
      expect(name('battery')).toBe('Bateria, 76 %, Małe');
      press('layout-field-speed');
      expect(heard('layout-data-distance').label).toBe('Dystans, Brak pomiaru');
      expect(text()).not.toContain('32,4');
    },
  );

  it('counts the ride time while standing and not on pause', () => {
    look = { reading: { ...READING, measuring: true } };
    mount('standing');
    expect(text()).toContain('01:24:36');
    act(() => void jest.advanceTimersByTime(2000));
    expect(text()).toContain('01:24:38');
    act(() => tree.unmount());
    look = {};
    mount('paused');
    act(() => void jest.advanceTimersByTime(5000));
    expect(text()).toContain('01:24:36');
  });

  it('gives the reason of a missing average to the screen reader once', () => {
    look = { reading: { ...READING, average: '—', noAverage: true } };
    mount('paused');
    expect(name('avgSpeed')).toBe('Śr. prędkość, nieznana, bo telefon nie zapisał części jazdy, Małe');
  });

  it('a new value during a drag neither drops the field nor changes the draft', () => {
    mount('standing');
    const held = getByGestureTestId('layout-resize-distance') as unknown as {
      handlers: { onUpdate: (e: object) => void; onEnd: (e: object, success: boolean) => void };
    };
    const pull = { translationX: 130, translationY: 0 };
    act(() => held.handlers.onUpdate(pull));
    look = { reading: { ...READING, distance: '32,5' } };
    act(() => tree.update(element('standing')));
    expect(name('distance')).toBe('Dystans, 32,5 km, Szerokie');
    act(() => held.handlers.onEnd(pull, true));
    expect(saved()).toContain('distance:wide');
  });
});

describe('a version without a map', () => {
  beforeEach(() => {
    mockMapInApp = false;
  });

  it('edits only the first screen and leaves the hidden one stored', () => {
    mount();
    expect(text()).toContain('Ekran 1 z 1');
    expect(disabled('layout-next')).toBe(true);
    expect(disabled('layout-remove-screen')).toBe(true);
    gesture('layout-resize-distance', 130, 0);
    press('layout-done');
    const { screens } = parseScreenLayout(stored);
    expect(fields()).toContain('distance:wide');
    expect(screens[1]).toEqual(createDefaultScreenLayout().screens[1]);
  });

  it('adds a screen of numbers at once, in the place of the hidden one', () => {
    mount();
    press('layout-add-screen');
    expect(all('layout-question')).toHaveLength(0);
    expect(text()).toContain('Ekran 2 z 2');
    press('layout-add-screen');
    expect(text()).toContain('Ekran 3 z 3');
    expect(disabled('layout-add-screen')).toBe(true);
    press('layout-done');
    const { screens } = parseScreenLayout(stored);
    expect(screens).toHaveLength(3);
    expect(screens.flatMap((screen) => screen.fields).some(({ data }) => data === 'map')).toBe(false);
  });

  const remove = () => {
    press('layout-remove-screen');
    press('layout-confirm');
  };

  it('brings the hidden screen back when the rider takes the added one away', () => {
    mount();
    press('layout-add-screen');
    press('layout-add-screen');
    remove();
    remove();
    expect(text()).toContain('Ekran 1 z 1');
    // Nothing is different from before: no question and nothing to save.
    press('layout-done');
    expect(storage.set).not.toHaveBeenCalled();
    press('layout-cancel');
    expect(all('layout-question')).toHaveLength(0);
  });

  it('brings it back also when the own screen was saved before, next to what else changed', () => {
    mount();
    press('layout-add-screen');
    press('layout-done');
    expect(fields(1)).toContain('avgSpeed:wide');
    act(() => tree.unmount());
    mount();
    gesture('layout-resize-distance', 130, 0);
    press('layout-next');
    remove();
    expect(saved()).toContain('distance:wide');
    expect(parseScreenLayout(stored).screens[1]).toEqual(createDefaultScreenLayout().screens[1]);
  });

  it('does not offer the map', () => {
    mount();
    press('layout-field-distance');
    expect(all('layout-data-map')).toHaveLength(0);
    expect(heard('layout-data-clock').state.disabled).toBe(false);
    expect(text()).not.toContain('Mapa');
  });

  it('says that everything is used without counting the map', () => {
    store(small('speed', 'distance', 'time', 'avgSpeed', 'elevation', 'clock', 'battery'));
    mount();
    press('layout-field-speed');
    expect(text()).toContain('Wszystkie dane są już na tym ekranie.');
  });

  it('keeps a map the rider has already placed, until it is changed', () => {
    store(small('speed'), [{ data: 'map', size: 'large' }, ...small('clock')]);
    mount();
    press('layout-next');
    press('layout-field-map');
    expect(heard('layout-data-map').state.checked).toBe(true);
    press('layout-data-time');
    expect(all('layout-data-map')).toHaveLength(0);
    press('layout-back');
    press('layout-done');
    expect(fields(1)).toEqual(['time:large', 'clock:small']);
  });

  it('does not take away the open screen when it becomes the default one', () => {
    store(small('clock'), [{ data: 'map', size: 'large' }, ...small('distance', 'speed')]);
    mount();
    press('layout-next');
    press('layout-field-distance');
    press('layout-later');
    expect(text()).toContain('Pole: Dystans');
    press('layout-back');
    expect(text()).toContain('Ekran 2 z 2');
  });

  it('restores one screen and says so', () => {
    store(small('clock'), small('time'));
    mount();
    press('layout-reset');
    expect(text()).toContain('Wróci jeden ekran i jego pola.');
    press('layout-confirm');
    expect(text()).toContain('Ekran 1 z 1');
    press('layout-done');
    expect(parseScreenLayout(stored)).toEqual(createDefaultScreenLayout());
  });
});

describe('night', () => {
  const hex = (colours: object) => new Set(JSON.stringify(colours).toLowerCase().match(/#[0-9a-f]{3,8}/g));
  const day = hex([ALPINE_DAY, ALPINE_DAY_COMPONENT]);
  const nightOnly = hex([ALPINE_NIGHT_RIDE, ALPINE_NIGHT_ACTION_SHADOW]);
  /** Every colour that ends up on the screen. */
  const colours = () => {
    const used = tree.root
      .findAll((node) => typeof node.type === 'string' && node.props.style != null)
      .map((node) => StyleSheet.flatten(node.props.style));
    return [...hex(used)];
  };
  const views: [string, () => void][] = [
    ['the editor', () => undefined],
    ['the field panel', () => press('layout-field-time')],
    ['the panel with the map', () => {
      press('layout-next');
      press('layout-field-map');
    }],
    ['the new screen', () => press('layout-add-screen')],
    ['the reset', () => press('layout-reset')],
    ['the screen removal', () => press('layout-remove-screen')],
    ['dropped changes', () => {
      gesture('layout-resize-distance', 130, 0);
      press('layout-cancel');
    }],
  ];

  it.each(views.flatMap(([view, open]) => [1, 2].map((scale) => [view, scale, open] as const)))(
    'has no day colour in %s, text x%i',
    (_name, fontScale, open) => {
      mockWindow = { ...mockWindow, fontScale };
      look = { night: true };
      mount('paused');
      open();
      const used = colours();
      expect(used).toContain(ALPINE_NIGHT_RIDE.ink);
      expect(used.filter((colour) => day.has(colour) && !nightOnly.has(colour))).toEqual([]);
      for (const node of tree.root.findAllByType(Text)) {
        expect([ALPINE_NIGHT_RIDE.ink]).toContain((StyleSheet.flatten(node.props.style) as { color: string }).color);
      }
    },
  );

  it('has night arrows', () => {
    look = { night: true };
    mount('paused');
    const arrow = () => StyleSheet.flatten(pressable('layout-next')!.props.style) as object;
    expect(arrow()).toMatchObject({ backgroundColor: ALPINE_NIGHT_RIDE.speedFace });
    expect(pressable('layout-next')!.findByType(Image).props.source).toEqual(
      jest.requireActual('../../src/presentation/alpine/icons').getAlpineIcon('night', 'ui-arrow-right'),
    );
  });

  it('is off unless asked for: Settings stay in day colours', () => {
    mount();
    expect(colours()).toContain(ALPINE_DAY.ink);
    expect(colours()).not.toContain(ALPINE_NIGHT_RIDE.speedFace);
  });
});

describe('the texts of a field fit in it', () => {
  const large = (data: Field['data']): Field => ({ data, size: 'large' });
  const wide = (data: Field['data']): Field => ({ data, size: 'wide' });
  const LAYOUTS: Field[][] = [
    createDefaultScreenLayout().screens[0]!.fields,
    small('speed', 'distance', 'time', 'avgSpeed', 'elevation', 'clock', 'battery'),
    [large('speed'), large('time'), ...small('distance')],
    [large('avgSpeed'), wide('time'), wide('speed'), wide('distance')],
    [wide('speed'), wide('distance'), wide('time'), wide('avgSpeed'), wide('elevation')],
  ];

  it.each([1, 1.15, 1.3, 1.5, 2])('text x%f', (fontScale) => {
    mockWindow = { ...mockWindow, fontScale };
    type Line = { lineHeight: number; fontSize: number; allowFontScaling?: boolean };
    for (const layout of LAYOUTS) {
      store(layout);
      mount('paused');
      const grid = all('layout-grid')[0]!;
      const { width } = StyleSheet.flatten(grid.props.style) as { width: number };
      const { height } = StyleSheet.flatten(grid.props.style) as { height: number };
      const rects = placeFields(layout, { width, height });
      for (const { data } of layout) {
        const lines = pressable(`layout-field-${data}`)!
          .findAllByType(Text)
          .map((node) => ({ ...node.props, ...(StyleSheet.flatten(node.props.style) as { lineHeight: number; fontSize: number }) }) as Line);
        // The unit is inside the number: a name and a number, both of their final size.
        const [first, number] = lines;
        expect(StyleSheet.flatten(pressable(`layout-field-${data}`)!.props.style)).toMatchObject({ paddingHorizontal: DRAWN_PADDING });
        expect(lines.every((line) => line.allowFontScaling === false)).toBe(true);
        expect(first!.lineHeight + number!.lineHeight).toBeLessThanOrEqual(rects.find((r) => r.data === data)!.height - 4);
        expect(number!.fontSize).toBeGreaterThanOrEqual(data === 'time' ? 32 : 40);
      }
      act(() => tree.unmount());
    }
    mount();
  });
});

describe('a failure outside of drawing goes to the host', () => {
  const broken = () => {
    throw new Error('broken');
  };
  const NONE = {}; // an event without its data
  const paths: Record<string, () => void> = {
    'a gesture': () => {
      const held = getByGestureTestId('layout-move-distance') as unknown as { handlers: { onUpdate: (e: unknown) => void } };
      act(() => held.handlers.onUpdate(undefined));
    },
    'the end of a gesture': () => {
      const held = getByGestureTestId('layout-move-distance') as unknown as {
        handlers: { onEnd: (e: unknown, success: boolean) => void };
      };
      act(() => held.handlers.onEnd(undefined, true));
    },
    'the action of a screen reader': () =>
      act(() => pressable('layout-field-distance')!.props.onAccessibilityAction(NONE)),
    'a button': () => {
      look = { onClose: broken };
      act(() => tree.update(element('paused')));
      press('layout-cancel');
    },
    'the system back': () => {
      look = { onClose: broken };
      act(() => tree.update(element('paused')));
      expect(back()).toBe(true);
    },
    'the timer of the hour': () => {
      jest.spyOn(Date.prototype, 'getHours').mockImplementationOnce(broken);
      act(() => void jest.advanceTimersByTime(2000));
    },
  };

  it.each(Object.keys(paths))('%s', (path) => {
    failing = true;
    jest.useFakeTimers();
    store(small('speed', 'distance', 'clock'));
    mount('paused');
    const kept = stored;
    paths[path]!();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(stored).toBe(kept);
    jest.useRealTimers();
  });

  it('the closing by movement', async () => {
    failing = true;
    look = { onClose: broken };
    mount('paused');
    await become('moving');
    expect(onError).toHaveBeenCalledTimes(1);
  });
});
