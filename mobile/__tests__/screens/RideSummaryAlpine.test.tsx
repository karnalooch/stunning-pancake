/** New ride summary (#424 PR-11): "sent" only when it is; a ride sent later stops waiting (#476). */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import * as Haptics from 'expo-haptics';

jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View };
});
jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(async () => undefined),
  impactAsync: jest.fn(async () => undefined),
  NotificationFeedbackType: { Success: 'success' },
  ImpactFeedbackStyle: { Medium: 'medium', Heavy: 'heavy' },
}));
jest.mock('../../src/theme/useAlpineFonts', () => ({ useAlpineFonts: () => undefined }));
jest.mock('../../src/services/GpsSyncManager', () => ({
  hasRideWaitingToBeSent: jest.fn(() => false),
  isRideWaitingToBeSent: jest.fn(() => false),
}));

import type { RideFinishState } from '../../src/features/ride/model/RideFinishState';
import { DELIVERY_CHECK_MS } from '../../src/features/ride/useRideDelivered';
import { useI18n } from '../../src/i18n/useI18n';
import { hasRideWaitingToBeSent, isRideWaitingToBeSent } from '../../src/services/GpsSyncManager';
import { RiderPreferencesService } from '../../src/services/RiderPreferencesService';
import { RideSummaryAlpine } from '../../src/screens/alpine/RideSummaryAlpine';

const summary = { distanceKm: 19.6, elapsedS: 2538, elevationGainM: 145.4 };
const PENDING: RideFinishState = { kind: 'pending-finalization', summary, pendingUpload: 3 };
const FAILED: RideFinishState = { kind: 'recovery-required', summary, reason: 'Durable storage unavailable' };
const AFTER_RESTART: RideFinishState = {
  kind: 'recovery-required',
  reason: 'pending-finalization-after-relaunch',
};

const waiting = jest.mocked(hasRideWaitingToBeSent);
const haptics = jest.spyOn(RiderPreferencesService, 'isHapticsEnabled');
let tree: TestRenderer.ReactTestRenderer;
const mount = (finishState: RideFinishState, props: Partial<React.ComponentProps<typeof RideSummaryAlpine>> = {}) =>
  act(() => {
    tree = TestRenderer.create(<RideSummaryAlpine finishState={finishState} userId={7} {...props} />);
  });
const find = (testID: string) => tree.root.findAllByProps({ testID })[0];
const text = () => JSON.stringify(tree.toJSON());
const later = () => act(() => jest.advanceTimersByTime(DELIVERY_CHECK_MS));
/** The small state under "Ride saved"; absent when the ride is not headed so. */
const sendState = () => tree.root.findAllByProps({ testID: 'ride-summary-send-state' })[0]?.props.children;
const heading = () => tree.root.findAll((n) => n.props.variant === 'title')[0]!.props.children;

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  waiting.mockReturnValue(false);
  act(() => useI18n.getState().setLocale('pl'));
});
afterEach(() => {
  act(() => tree.unmount());
  jest.useRealTimers();
});

test('confirmed by the server: sent, celebrated once, can be shared', () => {
  const onShare = jest.fn();
  const onBackToHub = jest.fn();
  mount({ kind: 'durable-success', summary }, { onShare, onBackToHub });
  expect(find('ride-summary-durable-success')).toBeDefined();
  expect([heading(), sendState()]).toEqual(['Jazda zapisana', 'Wysłana']);
  expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1);
  expect(find('ride-summary-distance')!.props.accessibilityLabel).toBe('Dystans: 19,6 km');
  expect(find('ride-summary-time')!.props.accessibilityLabel).toBe('Czas jazdy: 00:42:18');
  expect(find('ride-summary-average')!.props.accessibilityLabel).toBe('Śr. prędkość: 27,8 km/h');
  expect(find('ride-summary-elevation')!.props.accessibilityLabel).toBe('Przewyższenie: około 145 metrów');
  act(() => find('ride-summary-share')!.props.onPress());
  act(() => find('ride-summary-back-home')!.props.onPress());
  expect(onShare).toHaveBeenCalledTimes(1);
  expect(onBackToHub).toHaveBeenCalledTimes(1);
  later();
  expect(waiting).not.toHaveBeenCalled();
});

test('"Send feedback" is there only when it may be opened (#557)', () => {
  const onReport = jest.fn();
  mount(PENDING, { onReport });
  act(() => find('ride-summary-report')!.props.onPress());
  expect(onReport).toHaveBeenCalledTimes(1);
  act(() => tree.unmount());
  mount(PENDING);
  expect(find('ride-summary-report')).toBeUndefined();
});

test('after a gap: a hint that does not say it was the phone for sure, and the way to the check (#511)', () => {
  const onCheckGps = jest.fn();
  mount({ ...PENDING, summary: { ...summary, unrecordedKm: 0.712 } }, { onCheckGps });
  expect(find('ride-summary-average')!.props.accessibilityLabel).toBe(
    'Śr. prędkość: nieznana, bo telefon nie zapisał części jazdy',
  );
  expect(text()).not.toContain('27,8');
  expect(text()).toContain('Dlatego nie liczymy średniej prędkości.');
  expect(text()).toContain('Telefon mógł uśpić 4VELO. Sprawdź ustawienia.');
  expect(text()).toContain('mógł też być brak sygnału GPS');
  act(() => find('ride-summary-check-gps')!.props.onPress());
  expect(onCheckGps).toHaveBeenCalledTimes(1);
  act(() => useI18n.getState().setLocale('en'));
  expect(text()).toContain('That is why there is no average speed.');
  expect(text()).toContain('The phone may have put 4VELO to sleep.');
  act(() => tree.unmount());
  // The time of the gap is known: the true average (#565), the hint stays.
  act(() => useI18n.getState().setLocale('pl'));
  mount({ ...PENDING, summary: { ...summary, unrecordedKm: 0.712, unrecordedS: 538 } }, { onCheckGps });
  expect(find('ride-summary-average')!.props.accessibilityLabel).toBe('Śr. prędkość: 35,3 km/h');
  expect(text()).not.toContain('Dlatego nie liczymy');
  expect(find('ride-summary-gap-hint')).toBeDefined();
  act(() => tree.unmount());
  mount({ ...PENDING, summary }, { onCheckGps });
  expect(find('ride-summary-gap-hint')).toBeUndefined();
  expect(find('ride-summary-check-gps')).toBeUndefined();
});

test('without movement: the time, the same word about sending and one short sentence (#569)', () => {
  const still = { distanceKm: 0, unrecordedKm: 0, elapsedS: 65, elevationGainM: 0 };
  mount({ kind: 'durable-success', summary: still });
  expect(sendState()).toBe('Wysłana');
  expect(find('ride-summary-distance')!.props.accessibilityLabel).toBe('Dystans: 0,0 km');
  expect(find('ride-summary-time')!.props.accessibilityLabel).toBe('Czas jazdy: 00:01:05');
  expect(text()).toContain('Telefon nie zarejestrował ruchu.');
  act(() => useI18n.getState().setLocale('en'));
  expect(text()).toContain('The phone did not register any movement.');
  act(() => tree.unmount());
  act(() => useI18n.getState().setLocale('pl'));
  mount({ ...PENDING, summary: still });
  expect([heading(), sendState()]).toEqual(['Jazda zapisana', 'Czeka na wysłanie']);
  expect(find('ride-summary-no-movement')).toBeDefined();
  // A gap is movement the phone did not record, and a normal ride needs no such word.
  for (const other of [{ ...still, unrecordedKm: 0.712 }, summary]) {
    act(() => tree.unmount());
    mount({ ...PENDING, summary: other });
    expect(find('ride-summary-no-movement')).toBeUndefined();
  }
});

test('a part without a recording is shown apart, never inside the distance (#497)', () => {
  mount({ ...PENDING, summary: { ...summary, unrecordedKm: 0.712 } });
  expect(find('ride-summary-distance')!.props.accessibilityLabel).toBe('Dystans: 19,6 km');
  expect(text()).toContain('ok. 0,7 km bez zapisu');
  expect(text()).toContain('Tego odcinka nie ma w dystansie.');
  act(() => useI18n.getState().setLocale('en'));
  expect(text()).toContain('about 0.7 km not recorded');
  act(() => tree.unmount());
  mount({ ...PENDING, summary: { ...summary, unrecordedKm: 0 } });
  expect(find('ride-summary-gap')).toBeUndefined();
});

test.each([
  ['pending-finalization', PENDING, 'Jazda zapisana', 'Czeka na wysłanie'],
  ['recovery-required', FAILED, 'Podsumowanie jazdy', 'Jazda zapisana w telefonie'],
  ['recovery-required', AFTER_RESTART, 'Podsumowanie jazdy', 'Poprzednia jazda jest w telefonie'],
])('%s: not called sent, no celebration, no sharing', (kind, state, head, words) => {
  mount(state);
  later();
  expect(find(`ride-summary-${kind}`)).toBeDefined();
  expect(heading()).toBe(head);
  expect(text()).toContain(words);
  expect(text()).not.toMatch(/Wysłana|Serwer potwierdził|Przyjęto|Przetworzono/);
  expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  expect(find('ride-summary-share')).toBeUndefined();
});

test('the end of the ride failed to save: no "Ride saved" heading and no sending state', () => {
  mount(FAILED);
  expect(heading()).toBe('Podsumowanie jazdy');
  expect(sendState()).toBeUndefined();
  expect(text()).not.toMatch(/"Jazda zapisana"/);
});

test('sharing is the clear action, the way back the calm one', () => {
  mount({ kind: 'durable-success', summary });
  const tone = (testID: string) => tree.root.findAllByProps({ testID })[0]!.props.tone ?? 'primary';
  expect(tone('ride-summary-share')).toBe('primary');
  expect(tone('ride-summary-back-home')).toBe('secondary');
});

test.each([360, 384])('%i dp with 150%% text: the whole state and both actions, nothing cut off', (width) => {
  const dimensions = jest
    .spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width, height: 780, scale: 3, fontScale: 1.5 });
  for (const state of [{ kind: 'durable-success', summary } as RideFinishState, PENDING, FAILED]) {
    mount(state);
    for (const node of tree.root.findAllByType('Text' as never)) {
      expect(node.props.numberOfLines).toBeUndefined();
      expect(node.props.allowFontScaling).not.toBe(false);
    }
    expect(find('ride-summary-back-home')).toBeDefined();
    act(() => tree.unmount());
  }
  dimensions.mockRestore();
  mount(PENDING);
});

test.each([
  ['after STOP without coverage', PENDING],
  ['found after a restart', AFTER_RESTART],
])('sent by the app itself while the summary is open (%s): it stops waiting', (_name, state) => {
  waiting.mockReturnValue(true);
  mount(state);
  later();
  // After a restart the words about the previous ride say it; after STOP the small state does.
  expect(text()).toContain('Czeka na wysłanie');
  waiting.mockReturnValue(false);
  later();
  expect(waiting).toHaveBeenLastCalledWith(7);
  expect(find('ride-summary-delivered-later')).toBeDefined();
  expect(sendState()).toBe('Wysłana');
  expect(text()).not.toContain('Czeka na wysłanie');
  // Rewards are not granted for it, so it is not celebrated either.
  expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  const asked = waiting.mock.calls.length;
  later();
  expect(waiting).toHaveBeenCalledTimes(asked);
});

test('sent between STOP and the first look of the summary: it does not go on waiting (#658)', () => {
  mount({ ...PENDING, rideId: 502 });
  expect(sendState()).toBe('Wysłana');
  act(() => tree.unmount());
  mount(PENDING); // nobody knows that it was in the queue
  later();
  expect(sendState()).not.toBe('Wysłana');
});

test('an earlier ride of the account goes on waiting: the summary tells about its own ride (#443)', () => {
  waiting.mockReturnValue(true);
  const thisOne = jest.mocked(isRideWaitingToBeSent).mockReturnValue(true);
  mount({ ...PENDING, rideId: 502 });
  later();
  expect(sendState()).toBe('Czeka na wysłanie');
  thisOne.mockReturnValue(false);
  later();
  expect(thisOne).toHaveBeenLastCalledWith(502);
  expect(sendState()).toBe('Wysłana');
});

test('STOP failed: another ride of the account being sent does not make this one sent', () => {
  waiting.mockReturnValue(true);
  mount(FAILED);
  later();
  waiting.mockReturnValue(false);
  later();
  expect(find('ride-summary-recovery-required')).toBeDefined();
  expect(sendState()).not.toBe('Wysłana');
});

test.each([
  ['pl', 'Jazda zapisana w telefonie', 'Aplikacja będzie ponawiać wysyłanie.'],
  ['en', 'Ride saved on the phone', 'The app will keep trying to send it.'],
] as const)('STOP failed after it was recorded (%s): saved, sent by the app, no advice to restart', (locale, title, body) => {
  act(() => useI18n.getState().setLocale(locale));
  mount(FAILED);
  expect(text()).toContain(title);
  expect(text()).toContain(body);
  expect(text()).not.toMatch(/Uruchom|Restart|Nie udało się|could not/);
});

test('the store cannot be read while the summary is open: not called sent, asked again', () => {
  waiting.mockReturnValue(true);
  mount(PENDING);
  waiting.mockImplementation(() => {
    throw new Error('unreadable');
  });
  later();
  expect(sendState()).not.toBe('Wysłana');
  waiting.mockReset().mockReturnValue(false);
  later();
  expect(sendState()).toBe('Wysłana');
});

test('vibrations switched off in Settings stay off here too', () => {
  haptics.mockReturnValueOnce(false);
  mount({ kind: 'durable-success', summary });
  expect(Haptics.notificationAsync).not.toHaveBeenCalled();
});

test('a large text does not split the long title in the middle of a word', () => {
  mount(PENDING);
  const title = tree.root.findAll((n) => n.props.children === 'Jazda zapisana' && n.props.maxFontSizeMultiplier)[0];
  expect(title!.props.maxFontSizeMultiplier).toBeLessThanOrEqual(1.2);
});

test('a ride found after a restart shows no made-up 0,0 km', () => {
  mount(AFTER_RESTART);
  expect(find('ride-summary-metrics')).toBeUndefined();
  expect(text()).not.toContain('0,0');
});

test('the next ride on an open summary starts from its own state', () => {
  waiting.mockReturnValue(true);
  mount(PENDING);
  waiting.mockReturnValue(false);
  later();
  expect(sendState()).toBe('Wysłana');
  waiting.mockReturnValue(true);
  act(() => tree.update(<RideSummaryAlpine finishState={{ ...PENDING }} userId={7} />));
  expect(sendState()).toBe('Czeka na wysłanie');
});

test('the summary average leaves out the way counted while standing too', () => {
  mount({ ...PENDING, summary: { distanceKm: 10, elapsedS: 2100, stoppedS: 300, stoppedM: 500 } });
  expect(find('ride-summary-average')!.props.accessibilityLabel).toBe('Śr. prędkość: 19,0 km/h');
  expect(find('ride-summary-distance')!.props.accessibilityLabel).toBe('Dystans: 10,0 km');
});

test('the summary average leaves out standing; distance and ride time are whole (item 141)', () => {
  mount({ ...PENDING, summary: { distanceKm: 10, elapsedS: 2100, stoppedS: 300 } });
  expect(find('ride-summary-average')!.props.accessibilityLabel).toBe('Śr. prędkość: 20,0 km/h');
  expect(find('ride-summary-distance')!.props.accessibilityLabel).toBe('Dystans: 10,0 km');
  expect(find('ride-summary-time')!.props.accessibilityLabel).toBe('Czas jazdy: 00:35:00');
});
