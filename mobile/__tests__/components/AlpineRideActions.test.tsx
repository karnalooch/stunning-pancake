import * as fs from 'fs';
import * as path from 'path';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { AlpineRideActions } from '../../src/components/ride/alpine/AlpineRideActions';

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
        },
      },
    },
  }),
}));

const mockTrigger = jest.fn();
const mockPlay = jest.fn();
jest.mock('../../src/services/HapticService', () => ({
  HapticService: { trigger: (...args: unknown[]) => mockTrigger(...args) },
}));
jest.mock('../../src/services/SoundService', () => ({
  SoundService: { play: (...args: unknown[]) => mockPlay(...args) },
}));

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

describe('AlpineRideActions (hold-to-stop carried over from RideActionBar)', () => {
  beforeEach(() => {
    mockTrigger.mockClear();
    mockPlay.mockClear();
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

  test('stop is announced with the hold instruction; label shows an indicator while armed', () => {
    const { tree, byId } = mount();
    const stop = byId('ride-stop-button');
    expect(stop.props.accessibilityLabel).toBe('Hold to stop');
    act(() => stop.props.onPressIn());
    const texts = tree.root.findAllByType('Text' as never).map((n) => n.props.children);
    expect(texts).toContain('…');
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
