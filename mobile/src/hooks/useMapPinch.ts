import { useEffect, useRef, useState } from 'react';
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

/**
 * Zoom with two fingers (#964). Not the gesture of MapLibre: that one lets the screens of the grid
 * scroll away under the fingers. While they move the zoom lives here, so only the map is drawn again.
 *
 * What was held is let go however the gesture ends: fingers up, cancelled by Android, an error, or the
 * map taken away, also because the app left the screen.
 */
export function useMapPinch({ chosen, onChosen, onHeld, guard }: MapPinch) {
  const [live, setLive] = useState<number | null>(null);
  const now = useRef({ held: false, from: chosen, zoom: null as number | null, frame: null as number | null });

  const letGo = () => {
    const pinch = now.current;
    if (pinch.frame !== null) cancelAnimationFrame(pinch.frame);
    pinch.frame = null;
    if (pinch.zoom !== null) onChosen(pinch.zoom);
    pinch.zoom = null;
    if (pinch.held) onHeld?.(false);
    pinch.held = false;
    setLive(null);
  };
  const last = useRef(letGo);
  useEffect(() => {
    last.current = letGo;
  });
  useEffect(() => () => last.current(), []);

  const gesture = Gesture.Pinch()
    .withTestId('ride-map-pinch')
    .runOnJS(true)
    .onTouchesDown(
      guard(({ numberOfTouches }) => {
        if (numberOfTouches < 2 || now.current.held) return;
        now.current.held = true;
        onHeld?.(true);
      }),
    )
    .onStart(
      guard(() => {
        now.current.from = chosen;
        now.current.zoom = chosen;
      }),
    )
    .onUpdate(
      guard(({ scale }) => {
        const pinch = now.current;
        if (pinch.zoom === null || !(scale > 0)) return;
        pinch.zoom = inRange(pinch.from + Math.log2(scale));
        // The camera moves once a frame, however many events there are.
        pinch.frame ??= requestAnimationFrame(
          guard(() => {
            pinch.frame = null;
            setLive(pinch.zoom);
          }),
        );
      }),
    )
    .onFinalize(guard(letGo));

  return { gesture, zoom: live ?? chosen, pinching: live !== null };
}
