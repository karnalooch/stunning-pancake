import * as fs from 'fs';
import * as path from 'path';
import React from 'react';
import { AccessibilityInfo } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import { AlpineRideActions } from '../../src/components/ride/alpine/AlpineRideActions';
import { AlpineButton } from '../../src/presentation/alpine/AlpineButton';

jest.useFakeTimers();

jest.mock('../../src/i18n/useI18n', () => ({
  useI18n: () => ({
    t: {
      ride: {
        actions: {
          stopConfirm: 'Hold to stop',
          alpineEnd: 'End',
          alpineResume: 'Resume',
          alpinePause: 'Pause',
          alpineHoldHint: 'Hold End longer',
          alpineEndAction: 'End ride',
          alpineEndHint: 'Hold to end the ride',
          alpineEndReaderHint: 'Double-tap to end',
        },
      },
    },
  }),
}));

const mockTrigger = jest.fn();
jest.mock('../../src/services/HapticService', () => ({
  HapticService: { trigger: (...args: unknown[]) => mockTrigger(...args) },
}));
const flush = async () => {
  await act(async () => {
    await Promise.resolve();
  });
};

function mount(props: Partial<React.ComponentProps<typeof AlpineRideActions>> = {}) {
  const onStop = jest.fn();
  const onPause = jest.fn();
  const onResume = jest.fn();
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => {
    tree = TestRenderer.create(
      <AlpineRideActions isPaused={false} onPause={onPause} onResume={onResume} onStop={onStop} {...props} />,
    );
  });
  const byId = (id: string) => tree.root.find((n) => n.props?.testID === id && typeof n.props?.accessibilityState === 'object');
  return { tree, onStop, onPause, onResume, byId };
}

describe('AlpineRideActions TalkBack and short taps', () => {
  beforeEach(() => {
    jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockImplementation(() => new Promise(() => {}));
  });
  afterEach(() => jest.restoreAllMocks());

  test('a too-short press shows the hold hint, announces it, and does not stop', () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    const { tree, onStop, byId } = mount();
    const stop = byId('ride-stop-button');
    // How to end is written before the first touch and stays in the same place.
    const before = tree.root.findAll((n) => n.props?.testID === 'ride-stop-hint' && typeof n.props.children === 'string');
    expect(before[0]!.props.children).toBe('Hold to end the ride');
    act(() => {
      stop.props.onPressIn();
      jest.advanceTimersByTime(200);
      stop.props.onPressOut();
    });
    const hint = tree.root.findAll((n) => n.props?.testID === 'ride-stop-hold-hint' && typeof n.props.children === 'string');
    expect(hint[0]!.props.children).toBe('Hold to end the ride');
    expect(announce).toHaveBeenCalledWith('Hold End longer');
    act(() => {
      jest.advanceTimersByTime(6000);
    });
    expect(tree.root.findAll((n) => n.props?.testID === 'ride-stop-hold-hint').length).toBe(0);
    expect(onStop).not.toHaveBeenCalled();
  });

  test('a too-short press shows the hold hint also after a failed action', () => {
    jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    const { tree, byId } = mount({ failed: 'pause' });
    const has = (id: string) => tree.root.findAll((node) => node.props?.testID === id).length > 0;
    expect(has('ride-pause-failed')).toBe(true);
    act(() => {
      byId('ride-stop-button').props.onPressIn();
      byId('ride-stop-button').props.onPressOut();
    });
    expect([has('ride-stop-hold-hint'), has('ride-pause-failed')]).toEqual([true, false]);
    act(() => {
      jest.advanceTimersByTime(6000);
    });
    expect([has('ride-stop-hold-hint'), has('ride-pause-failed')]).toEqual([false, true]);
  });

  test('without a screen reader a plain onPress never stops the ride', async () => {
    jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
    const { onStop, byId } = mount();
    await flush();
    expect(byId('ride-stop-button').props.onPress).toBeUndefined();
    expect(onStop).not.toHaveBeenCalled();
  });

  test('with TalkBack a double-tap activation ends the ride without any hold', async () => {
    jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true);
    const { onStop, byId } = mount();
    await flush();
    const stop = byId('ride-stop-button');
    expect(stop.props.accessibilityHint).toBe('Double-tap to end');
    act(() => stop.props.onPress());
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  test('the "End ride" custom accessibility action ends the ride once per activation', () => {
    const { onStop, byId } = mount();
    const stop = byId('ride-stop-button');
    expect(stop.props.accessibilityActions).toEqual([{ name: 'endRide', label: 'End ride' }]);
    act(() => stop.props.onAccessibilityAction({ nativeEvent: { actionName: 'endRide' } }));
    expect(onStop).toHaveBeenCalledTimes(1);
    act(() => stop.props.onAccessibilityAction({ nativeEvent: { actionName: 'other' } }));
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  test('exact texts a rider sees after a too-short tap', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { stringsPl } = require('../../src/i18n/strings.pl');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { stringsEn } = require('../../src/i18n/strings.en');
    expect(stringsPl.ride.actions.alpineHoldHint).toBe('Przytrzymaj „Zakończ” przez około sekundę, aby zakończyć jazdę.');
    expect(stringsEn.ride.actions.alpineHoldHint).toBe('Press and hold “End” for about a second to finish the ride.');
    for (const { actions } of [stringsPl.ride, stringsEn.ride]) {
      // The accessible name starts with the visible word (voice control), the hint says something else.
      expect(actions.alpineEndAction.startsWith(actions.alpineEnd)).toBe(true);
      expect(actions.alpineEndHint).not.toBe(actions.alpineEndAction);
    }
    expect(stringsPl.ride.actions.alpineEndAction).toBe('Zakończ jazdę');
    expect(stringsPl.ride.actions.alpineEndHint).toBe('Przytrzymaj, aby zakończyć jazdę');
  });
});

describe('AlpineRideActions (hold-to-stop carried over from RideActionBar)', () => {
  beforeEach(() => {
    mockTrigger.mockClear();
    // Keep the screen-reader probe pending so no state update lands outside act().
    jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockImplementation(() => new Promise(() => {}));
  });

  test('calls onStop once when the 900 ms hold is reached, not before', () => {
    const { onStop, byId } = mount();
    const stop = byId('ride-stop-button');
    act(() => {
      stop.props.onPressIn();
      jest.advanceTimersByTime(899);
    });
    expect(onStop).not.toHaveBeenCalled();
    act(() => {
      jest.advanceTimersByTime(2);
    });
    expect(onStop).toHaveBeenCalledTimes(1);
    act(() => {
      stop.props.onPressOut();
      jest.advanceTimersByTime(2000);
    });
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  test('does not stop when released early', () => {
    const { onStop, byId } = mount();
    const stop = byId('ride-stop-button');
    act(() => {
      stop.props.onPressIn();
      jest.advanceTimersByTime(400);
      stop.props.onPressOut();
      jest.advanceTimersByTime(700);
    });
    expect(onStop).not.toHaveBeenCalled();
  });

  test('a second press-in restarts the hold instead of stacking timers (no double stop)', () => {
    const { onStop, byId } = mount();
    const stop = byId('ride-stop-button');
    act(() => {
      stop.props.onPressIn();
      jest.advanceTimersByTime(500);
      stop.props.onPressIn();
      jest.advanceTimersByTime(500);
    });
    expect(onStop).not.toHaveBeenCalled();
    act(() => {
      jest.advanceTimersByTime(500);
    });
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  test('unmount cancels a pending hold', () => {
    const { tree, onStop, byId } = mount();
    act(() => {
      byId('ride-stop-button').props.onPressIn();
    });
    act(() => tree.unmount());
    act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(onStop).not.toHaveBeenCalled();
  });

  test('the name starts with the visible word and the hold shows its progress', () => {
    const { tree, byId } = mount();
    const stop = byId('ride-stop-button');
    expect(stop.props.accessibilityLabel).toBe('End ride');
    expect(stop.props.accessibilityHint).toBe('Hold to end the ride');
    const progress = () => tree.root.findAllByType(AlpineButton)[1]!.props.progress;
    expect(progress()).toBeUndefined();
    act(() => stop.props.onPressIn());
    const shown = progress();
    act(() => {
      jest.advanceTimersByTime(450);
    });
    expect(shown.__getValue()).toBeGreaterThan(0.3);
    expect(shown.__getValue()).toBeLessThan(0.7);
    const texts = tree.root.findAllByType('Text' as never).map((n) => n.props.children);
    expect(texts).toContain('End');
    act(() => stop.props.onPressOut());
    expect(progress()).toBeUndefined();
    expect(shown.__getValue()).toBe(0);
  });

  test('pause, resume and end each have their own vibration', () => {
    const last = () => mockTrigger.mock.calls.at(-1);
    const running = mount();
    act(() => running.byId('ride-pause-button').props.onPress());
    expect(last()).toEqual(['ride_pause']);
    const paused = mount({ isPaused: true });
    act(() => paused.byId('ride-resume-button').props.onPress());
    expect(last()).toEqual(['ride_resume']);
    const stop = paused.byId('ride-stop-button');
    act(() => {
      stop.props.onPressIn();
      jest.advanceTimersByTime(899);
    });
    expect(last()).toEqual(['button_press']); // the hold has begun, the ride goes on
    act(() => {
      jest.advanceTimersByTime(2);
    });
    expect(last()).toEqual(['ride_end']);
    // A screen reader ends the ride without the hold, with the same vibration.
    mockTrigger.mockClear();
    act(() => stop.props.onAccessibilityAction({ nativeEvent: { actionName: 'endRide' } }));
    expect(mockTrigger.mock.calls).toEqual([['ride_end']]);
  });

  test('pause and resume keep their testIDs and callbacks', () => {
    const running = mount();
    act(() => running.byId('ride-pause-button').props.onPress());
    expect(running.onPause).toHaveBeenCalledTimes(1);
    expect(running.tree.root.findAll((n) => n.props?.testID === 'ride-resume-button').length).toBe(0);

    const paused = mount({ isPaused: true, resumeTestID: 'ride-paused-resume', stopTestID: 'ride-paused-stop' });
    act(() => paused.byId('ride-paused-resume').props.onPress());
    expect(paused.onResume).toHaveBeenCalledTimes(1);
    expect(paused.byId('ride-paused-stop')).toBeTruthy();
    expect(paused.tree.root.findAll((n) => n.props?.testID === 'ride-pause-button').length).toBe(0);
  });

  test('stays out of the recording path', () => {
    const src = fs.readFileSync(
      path.join(__dirname, '../../src/components/ride/alpine/AlpineRideActions.tsx'),
      'utf8',
    );
    expect(src).not.toMatch(/GpsSyncManager|gpsSyncStorage|rideSessionService|useRideLifecycle|mmkv/i);
    expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});
