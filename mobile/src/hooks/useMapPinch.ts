import { useEffect, useState } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { RIDE_MAP_ZOOM_RANGE } from '../map/mapStyle';
import type { Guard } from '../ride/guard';

interface MapPinch {
  /** The zoom chosen before. */
  chosen: number;
  /** Called once, when the fingers go. */
  onChosen: (zoom: number) => void;
  /** Two fingers are on the map: nothing under it may scroll until they go. */
  onHeld?: (held: boolean) => void;
  guard: Guard;
}

const inRange = (zoom: number) =>
  Math.round(Math.min(RIDE_MAP_ZOOM_RANGE.max, Math.max(RIDE_MAP_ZOOM_RANGE.min, zoom)) * 100) / 100;

/** One map's fingers. `show` gets the zoom under them, null when they are gone. */
function createPinch(show: (zoom: number | null) => void) {
  let held = false;
  let from = 0;
  let zoom: number | null = null;
  let frame: number | null = null;
  return {
    touch(fingers: number, onHeld: MapPinch['onHeld']) {
      if (fingers < 2 || held) return;
      held = true;
      onHeld?.(true);
    },
    start(chosen: number) {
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
export function useMapPinch({ chosen, onChosen, onHeld, guard }: MapPinch) {
  const [live, setLive] = useState<number | null>(null);
  const [pinch] = useState(() => createPinch(setLive));
  useEffect(() => () => pinch.letGo({ onChosen, onHeld }), [pinch, onChosen, onHeld]);

  const gesture = Gesture.Pinch()
    .withTestId('ride-map-pinch')
    .runOnJS(true)
    .onTouchesDown(guard(({ numberOfTouches }) => pinch.touch(numberOfTouches, onHeld)))
    .onStart(guard(() => pinch.start(chosen)))
    .onUpdate(guard(({ scale }) => pinch.spread(scale, guard)))
    .onFinalize(guard(() => pinch.letGo({ onChosen, onHeld })));

  return { gesture, zoom: live ?? chosen, pinching: live !== null };
}
