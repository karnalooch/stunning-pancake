import { useEffect, useMemo, useState } from 'react';
import * as Battery from 'expo-battery';
import { unguarded, type Guard } from '../ride/guard';
import { useWhileShown } from './useWhileShown';

const READ_EVERY_MS = 30_000;

const percent = (level: number) =>
  Number.isFinite(level) && level >= 0 ? Math.min(100, level * 100) : null;

/**
 * Returns current battery percentage (0-100), or null when unavailable.
 *
 * On Android `addBatteryLevelListener` speaks only when the battery becomes low or is fine
 * again, so between the two the level has to be read (#502). Reading costs nothing: the
 * system keeps the last value.
 */
export function useBatteryPct(enabled = true, guard: Guard = unguarded): number | null {
  const [batteryPct, setBatteryPct] = useState<number | null>(null);

  const read = useMemo(
    () =>
      guard(() => {
        Battery.getBatteryLevelAsync().then(
          (level) => setBatteryPct(percent(level)),
          () => setBatteryPct(null),
        );
      }),
    [guard],
  );
  useWhileShown(enabled, READ_EVERY_MS, read);

  useEffect(() => {
    if (!enabled) return undefined;
    const sub = Battery.addBatteryLevelListener(guard(({ batteryLevel }) => setBatteryPct(percent(batteryLevel))));
    return () => sub.remove();
  }, [enabled, guard]);

  return batteryPct;
}
