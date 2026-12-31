import React from 'react';
import { AccessibilityInfo } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import { AlpineRideActions } from '../../src/components/ride/alpine/AlpineRideActions';

jest.useFakeTimers();

jest.mock('../../src/services/HapticService', () => ({ HapticService: { trigger: jest.fn() } }));

/**
 * Drives the REAL Pressable (no mocked press handlers): a touch is
 * grant -> (time passes) -> release, exactly what the responder system sends.
 */
function touchEvent(timestamp = Date.now()) {
  return {
    nativeEvent: { touches: [], changedTouches: [], pageX: 0, pageY: 0, locationX: 0, locationY: 0, timestamp },
    persist: () => {},
    currentTarget: 1,
    target: 1,
  };
}

function mount(screenReader: boolean, onStop: () => void) {
  jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(screenReader);
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => {
    tree = TestRenderer.create(<AlpineRideActions isPaused={false} onPause={jest.fn()} onStop={onStop} />);
  });
  return tree;
}

const host = (tree: TestRenderer.ReactTestRenderer) =>
  tree.root.find((n) => n.props?.testID === 'ride-stop-button' && typeof n.props.onResponderGrant === 'function');

async function settle() {
  await act(async () => {
    await Promise.resolve();
  });
}

async function press(tree: TestRenderer.ReactTestRenderer, heldMs: number) {
  const h = host(tree);
  await act(async () => {
    h.props.onResponderGrant(touchEvent());
  });
  await act(async () => {
    jest.advanceTimersByTime(heldMs);
  });
  await act(async () => {
    h.props.onResponderRelease(touchEvent());
  });
  await act(async () => {
    jest.advanceTimersByTime(10);
  });
}

describe('AlpineRideActions on a real Pressable: one press stops at most once', () => {
  afterEach(() => jest.restoreAllMocks());

  test.each([
    [false, 100, 0],
    [false, 800, 0],
    [false, 1000, 1],
    [false, 2500, 1],
    [false, 5000, 1],
    [true, 1000, 1],
    [true, 2300, 1],
    [true, 2500, 1],
    [true, 4000, 1],
    [true, 10000, 1],
  ])('screen reader=%s, held %i ms -> %i onStop', async (reader, held, expected) => {
    const onStop = jest.fn();
    const tree = mount(reader, onStop);
    await settle();
    await press(tree, held);
    expect(onStop).toHaveBeenCalledTimes(expected);
  });

  test('the screen reader switching on or off during the hold still gives one onStop', async () => {
    for (const [before, after] of [[false, true], [true, false]] as [boolean, boolean][]) {
      const onStop = jest.fn();
      let listener: ((enabled: boolean) => void) | undefined;
      jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((_: string, cb: (e: boolean) => void) => {
        listener = cb;
        return { remove: jest.fn() };
      }) as never);
      const tree = mount(before, onStop);
      await settle();
      const h = host(tree);
      await act(async () => {
        h.props.onResponderGrant(touchEvent());
      });
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
      await act(async () => {
        listener?.(after);
      });
      await act(async () => {
        jest.advanceTimersByTime(3000);
      });
      await act(async () => {
        host(tree).props.onResponderRelease(touchEvent());
      });
      await act(async () => {
        jest.advanceTimersByTime(10);
      });
      expect(onStop).toHaveBeenCalledTimes(1);
    }
  });

  test('unmounting during the hold never stops the ride', async () => {
    const onStop = jest.fn();
    const tree = mount(true, onStop);
    await settle();
    const h = host(tree);
    await act(async () => {
      h.props.onResponderGrant(touchEvent());
    });
    await act(async () => {
      jest.advanceTimersByTime(500);
    });
    act(() => tree.unmount());
    await act(async () => {
      jest.advanceTimersByTime(5000);
    });
    expect(onStop).not.toHaveBeenCalled();
  });

  test('a new press after a failed stop can stop again, with and without a screen reader', async () => {
    for (const reader of [false, true]) {
      const onStop = jest.fn();
      const tree = mount(reader, onStop);
      await settle();
      await press(tree, 3000); // first attempt (the caller reports a failure, ride keeps running)
      expect(onStop).toHaveBeenCalledTimes(1);
      await press(tree, 3000); // new press
      expect(onStop).toHaveBeenCalledTimes(2);
      if (!reader) {
        await press(tree, 200); // too short: no stop
        expect(onStop).toHaveBeenCalledTimes(2);
      }
    }
  });

  test('blocked while the ride is being ended, under the finger too; after an error it works again', async () => {
    for (const reader of [false, true]) {
      const onStop = jest.fn();
      const tree = mount(reader, onStop);
      await settle();
      const show = (stopping: boolean) =>
        act(() => tree.update(<AlpineRideActions isPaused={false} stopping={stopping} onPause={jest.fn()} onStop={onStop} />));
      onStop.mockImplementationOnce(() => show(true));
      await press(tree, 3000);
      expect(onStop).toHaveBeenCalledTimes(1);
      act(() => host(tree).props.onClick(touchEvent()));
      expect(onStop).toHaveBeenCalledTimes(1);
      show(false);
      // For a screen reader one activation is enough: it must not be taken for the old hold.
      if (reader) act(() => host(tree).props.onClick(touchEvent()));
      else await press(tree, 1000);
      expect(onStop).toHaveBeenCalledTimes(2);
    }
  });

  test('screen-reader activations are separate presses: each stops once and can be retried', async () => {
    const onStop = jest.fn();
    const tree = mount(true, onStop);
    await settle();
    // TalkBack double-tap = accessibility click on the host view -> Pressable onPress
    act(() => host(tree).props.onClick(touchEvent()));
    expect(onStop).toHaveBeenCalledTimes(1);
    const pressable = tree.root.find((n) => n.props?.testID === 'ride-stop-button' && typeof n.props.accessibilityActions === 'object');
    act(() => pressable.props.onAccessibilityAction({ nativeEvent: { actionName: 'endRide' } }));
    expect(onStop).toHaveBeenCalledTimes(2);
    // a click after a completed touch hold is not swallowed by the hold's gesture flag
    await press(tree, 1200);
    expect(onStop).toHaveBeenCalledTimes(3);
    act(() => host(tree).props.onClick(touchEvent()));
    expect(onStop).toHaveBeenCalledTimes(4);
  });
});

describe('JS is busy: the touch comes late, and its own times tell how long it was (#973)', () => {
  afterEach(() => jest.restoreAllMocks());

  /** Pressed at 1 000 000 and held so long; JS gets the press and the release at once, only later. */
  async function together(tree: TestRenderer.ReactTestRenderer, heldMs: number) {
    const h = host(tree);
    await act(async () => {
      h.props.onResponderGrant(touchEvent(1_000_000));
      h.props.onResponderRelease(touchEvent(1_000_000 + heldMs));
    });
    await act(async () => {
      jest.advanceTimersByTime(3_000);
    });
  }

  test.each([
    [false, 80, 0],
    [false, 850, 0],
    [false, 900, 1],
    [false, 1700, 1],
    [true, 1700, 1],
  ])('screen reader=%s, held %i ms, press and release at once -> %i onStop', async (reader, held, expected) => {
    const onStop = jest.fn();
    const tree = mount(reader, onStop);
    await settle();
    await together(tree, held);
    expect(onStop).toHaveBeenCalledTimes(expected);
  });

  test.each([
    [true, 1700, 1],
    [false, 1700, 1],
    [false, 300, 0],
  ])('screen reader=%s, the release comes before the timer after a hold of %i ms -> %i onStop', async (reader, held, expected) => {
    const onStop = jest.fn();
    const tree = mount(reader, onStop);
    await settle();
    const h = host(tree);
    await act(async () => {
      h.props.onResponderGrant(touchEvent(1_000_000));
    });
    await act(async () => {
      jest.advanceTimersByTime(400);
    });
    await act(async () => {
      h.props.onResponderRelease(touchEvent(1_000_000 + held));
    });
    await act(async () => {
      jest.advanceTimersByTime(3_000);
    });
    expect(onStop).toHaveBeenCalledTimes(expected);
  });

  test.each([
    ['a tap whose release waits behind the late timer', 200, 0],
    ['a finger that is still down', null, 1],
  ])('%s', async (_name, held, expected) => {
    const onStop = jest.fn();
    const tree = mount(false, onStop);
    await settle();
    const h = host(tree);
    const clock = jest.spyOn(performance, 'now').mockReturnValue(0);
    await act(async () => {
      h.props.onResponderGrant(touchEvent(1_000_000));
    });
    // JS did nothing for 5 s, and the timer is the first to run.
    clock.mockReturnValue(5_000);
    await act(async () => {
      jest.advanceTimersByTime(900);
    });
    if (held !== null) {
      await act(async () => {
        h.props.onResponderRelease(touchEvent(1_000_000 + held));
      });
    }
    await act(async () => {
      jest.advanceTimersByTime(3_000);
    });
    expect(onStop).toHaveBeenCalledTimes(expected);
  });
});
