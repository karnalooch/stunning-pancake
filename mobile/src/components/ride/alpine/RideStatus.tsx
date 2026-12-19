import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Image, StyleSheet, View } from 'react-native';
import { useBatteryPct } from '../../../hooks/useBatteryPct';
import { useGpsQuality } from '../../../hooks/useGpsQuality';
import { useWhileShown } from '../../../hooks/useWhileShown';
import { useI18n } from '../../../i18n/useI18n';
import { AlpineChip } from '../../../presentation/alpine/AlpineChip';
import { AlpineText } from '../../../presentation/alpine/AlpineText';
import { ALPINE_STATUS_ICONS, getAlpineIcon } from '../../../presentation/alpine/icons';
import { ALPINE_DAY, ALPINE_DAY_COMPONENT, ALPINE_FONT_FAMILY, ALPINE_NIGHT_RIDE, ALPINE_RADIUS } from '../../../theme/alpineIvory';
import { RIDE_FIELD_FACE } from './RideField';
import { rideStatusItems, type RideStatusId } from './rideStatusItems';

/** After a start or a resume the phone needs a moment to find GPS; that is no fault yet. */
const SEARCH_MS = 30_000;

/** GPS is missing: it was there and is gone, or it has been looked for long enough. */
function useGpsMissing(measuring: boolean, gpsSignal: boolean): boolean {
  const hadSignal = useRef(false);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    if (!measuring) hadSignal.current = false;
    else if (gpsSignal) hadSignal.current = true;
    if (!measuring || gpsSignal) return undefined;
    const wait = setTimeout(() => setMissing(true), hadSignal.current ? 0 : SEARCH_MS);
    return () => {
      clearTimeout(wait);
      setMissing(false);
    };
  }, [measuring, gpsSignal]);
  return missing;
}

function clockNow(): string {
  const now = new Date();
  return [now.getHours(), now.getMinutes()].map((part) => String(part).padStart(2, '0')).join(':');
}

function useClock(shown: boolean): string {
  const [clock, setClock] = useState(clockNow);
  useWhileShown(shown, 2_000, useCallback(() => setClock(clockNow()), []));
  return clock;
}

/**
 * The bar in place of a title (#502): recording, GPS, sending, battery, hour, sensors.
 * Quiet while everything works. A screen reader hears only a change for the worse and
 * back, not every new percent or minute.
 */
export function RideStatus({
  isPaused,
  isStopping,
  gpsSignal,
  unsent,
  unsentPoints,
  shown,
  night,
}: {
  isPaused: boolean;
  isStopping: boolean;
  gpsSignal: boolean;
  unsent: boolean;
  unsentPoints: number;
  shown: boolean;
  night: boolean;
}) {
  const { t } = useI18n();
  const measuring = !isPaused && !isStopping;
  const missing = useGpsMissing(measuring, gpsSignal);
  const quality = useGpsQuality(shown && measuring);
  const batteryPct = useBatteryPct(shown);
  const clock = useClock(shown);
  const gps = gpsSignal ? (quality ?? 'on') : missing ? 'none' : 'searching';
  const items = rideStatusItems({ isPaused, isStopping, gps, unsent, unsentPoints, batteryPct, clock }, t);

  const before = useRef<Map<RideStatusId, boolean> | null>(null);
  useEffect(() => {
    const known = before.current;
    before.current = new Map(known ?? []);
    for (const { id, label, problem, silent } of items) {
      before.current.set(id, problem !== undefined);
      const was = known?.get(id);
      if (was === undefined || was === (problem !== undefined)) continue;
      if (silent === 'always' || (silent === 'problem' && problem)) continue;
      AccessibilityInfo.announceForAccessibility(label);
    }
  });

  const ink = night ? ALPINE_NIGHT_RIDE.ink : ALPINE_DAY.ink;
  const alarm = night ? ALPINE_NIGHT_RIDE.chip : ALPINE_DAY_COMPONENT.chip;
  return (
    <View
      testID="ride-status"
      accessible
      accessibilityLabel={items.map(({ label, spoken }) => spoken ?? label).join('. ')}
      style={[styles.bar, night ? RIDE_FIELD_FACE.night : RIDE_FIELD_FACE.day]}
    >
      {items.map(({ id, label, problem, icon, chip }) =>
        chip ? (
          <AlpineChip key={id} testID="ride-state-chip" label={label} paused={!measuring} night={night} />
        ) : (
          <View
            key={id}
            testID={`ride-status-${id}`}
            style={[
              styles.item,
              problem ? [styles.problem, { backgroundColor: alarm.pausedFace, borderColor: alarm.pausedInk }] : null,
            ]}
          >
            {problem ? (
              <Image source={ALPINE_STATUS_ICONS[problem]} style={[styles.icon, { tintColor: alarm.pausedInk }]} />
            ) : icon ? (
              <Image source={getAlpineIcon(night ? 'night' : 'day', icon)} style={styles.icon} />
            ) : null}
            <AlpineText
              variant="caption"
              color={problem ? alarm.pausedInk : ink}
              style={[styles.text, problem ? styles.problemText : null]}
            >
              {label}
            </AlpineText>
          </View>
        ),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 12,
    rowGap: 6,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderWidth: 2,
    borderRadius: ALPINE_RADIUS.card,
  },
  item: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 28, maxWidth: '100%' },
  problem: { borderWidth: 2, borderRadius: 8, paddingHorizontal: 6 },
  text: { flexShrink: 1, fontVariant: ['tabular-nums'] },
  problemText: { fontFamily: ALPINE_FONT_FAMILY.bold },
  icon: { width: 20, height: 20 },
});
