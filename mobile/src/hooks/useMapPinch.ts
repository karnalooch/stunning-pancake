import { useEffect, useState } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { RIDE_MAP_ZOOM_RANGE } from '../map/mapStyle';
import type { Guard } from '../ride/guard';

interface MapPinch {
  /** The zoom chosen before. */
  chosen: number;
  /** Called once, when the fingers go. */
  onChosen: (zoom: number) => void;
  /** Two fingers are down: nothing under them may scroll until they go. */
  onHeld?: (held: boolean) => void;
  /** The fingers on the grid this map is in. */
  fingers: GridFingers;
  guard: Guard;
}

/** What a map does with two fingers. */
interface MapFingers {
  touch: (event: { numberOfTouches: number }) => void;
  start: () => void;
  spread: (event: { scale: number }) => void;
  letGo: () => void;
}

/**
 * The gestures of the grid (#964): the swipe between its screens and the pinch, which it hands to the
 * map that is there now. The pinch is on the whole grid and goes on beside the swipe, because of the
 * finger that swipes first: a gesture on the map alone would never see one that came down outside of
 * it, and Android cancels every gesture that is not told to go on beside a scroll that began.
 *
 * `onCaught`: a second finger came down on a swipe, and later all of them are gone. The grid is told
 * itself, because less than half way to the map there is no map yet.
 * `onDropped`: Android took a swipe away under the finger.
 */
export function createGridFingers({ onCaught, onDropped }: { onCaught: (caught: boolean) => void; onDropped: () => void }) {
  let map: MapFingers | null = null;
  let swiping = false;
  // Not written in place below: the Babel plugin of Reanimated makes a worklet of a function written in
  // a gesture, and that one would keep `map` as it is now, so no map at all.
  const on: MapFingers & Record<'swipe' | 'swipeOver', () => void> & { swiped: (event: unknown, ended: boolean) => void } = {
    touch: (event) => {
      map?.touch(event);
      if (swiping && event.numberOfTouches >= 2) onCaught(true);
    },
    start: () => map?.start(),
    spread: (event) => map?.spread(event),
    letGo: () => {
      map?.letGo();
      onCaught(false);
    },
    swipe: () => {
      swiping = true;
    },
    swipeOver: () => {
      swiping = false;
    },
    swiped: (_event, ended) => {
      if (!ended) onDropped();
    },
  };
  // Set as in the ScrollView of the gesture handler.
  const swipe = Gesture.Native()
    .withTestId('ride-grid-swipe')
    .runOnJS(true)
    .disallowInterruption(true)
    .shouldCancelWhenOutside(false)
    .onStart(on.swipe)
    .onEnd(on.swiped)
    .onFinalize(on.swipeOver);
  const pinch = Gesture.Pinch()
    .withTestId('ride-map-pinch')
    .runOnJS(true)
    .onTouchesDown(on.touch)
    .onStart(on.start)
    .onUpdate(on.spread)
    .onFinalize(on.letGo);
  return {
    gesture: Gesture.Simultaneous(swipe, pinch),
    handTo(next: MapFingers) {
      map = next;
      return () => {
        if (map === next) map = null;
      };
    },
  };
}
export type GridFingers = ReturnType<typeof createGridFingers>;

const inRange = (zoom: number) =>
  Math.round(Math.min(RIDE_MAP_ZOOM_RANGE.max, Math.max(RIDE_MAP_ZOOM_RANGE.min, zoom)) * 100) / 100;

/** One map's fingers. `show` gets the zoom under them, null when they are gone. */
function createPinch(show: (zoom: number | null) => void) {
  let held = false;
  let from = 0;
  let zoom: number | null = null;
  let frame: number | null = null;
  const hold = (onHeld: MapPinch['onHeld']) => {
    if (held) return;
    held = true;
    onHeld?.(true);
  };
  return {
    touch(fingers: number, onHeld: MapPinch['onHeld']) {
      if (fingers >= 2) hold(onHeld);
    },
    start(chosen: number, onHeld: MapPinch['onHeld']) {
      // Both fingers may be older than this map: a swipe brought it under them.
      hold(onHeld);
      from = chosen;
      zoom = chosen;
    },
    spread(scale: number, guard: Guard) {
      if (zoom === null || !(scale > 0)) return;
      zoom = inRange(from + Math.log2(scale));
      // The camera moves once a frame, however many events there are.
      frame ??= requestAnimationFrame(
        guard(() => {
          frame = null;
          show(zoom);
        }),
      );
    },
    letGo({ onChosen, onHeld }: Pick<MapPinch, 'onChosen' | 'onHeld'>) {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      if (zoom !== null) onChosen(zoom);
      zoom = null;
      if (held) onHeld?.(false);
      held = false;
      show(null);
    },
  };
}

/**
 * Zoom with two fingers (#964). Not the gesture of MapLibre: that one lets the screens of the grid
 * scroll away under the fingers. While they move the zoom lives here, so only the map is drawn again.
 *
 * What was held is let go however the gesture ends: fingers up, cancelled by Android, an error, or the
 * map taken away, also because the app left the screen. `onChosen` and `onHeld` have to stay the same
 * functions: another one ends the gesture.
 */
export function useMapPinch({ chosen, onChosen, onHeld, fingers, guard }: MapPinch) {
  const [live, setLive] = useState<number | null>(null);
  const [pinch] = useState(() => createPinch(setLive));
  useEffect(() => () => pinch.letGo({ onChosen, onHeld }), [pinch, onChosen, onHeld]);
  useEffect(
    () =>
      fingers.handTo({
        touch: guard(({ numberOfTouches }) => pinch.touch(numberOfTouches, onHeld)),
        start: guard(() => pinch.start(chosen, onHeld)),
        spread: guard(({ scale }) => pinch.spread(scale, guard)),
        letGo: guard(() => pinch.letGo({ onChosen, onHeld })),
      }),
    [fingers, pinch, chosen, onChosen, onHeld, guard],
  );

  return { zoom: live ?? chosen, pinching: live !== null };
}
