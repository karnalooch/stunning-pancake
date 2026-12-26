import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Image, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useBatteryPct } from '../../../hooks/useBatteryPct';
import { useGpsQuality } from '../../../hooks/useGpsQuality';
import { useWhileShown } from '../../../hooks/useWhileShown';
import { useI18n } from '../../../i18n/useI18n';
import { AlpineText } from '../../../presentation/alpine/AlpineText';
import { RIDE_STATUS_ICONS } from '../../../presentation/alpine/icons';
import { unguarded, type Guard } from '../../../ride/guard';
import { ALPINE_DAY, ALPINE_DAY_COMPONENT, ALPINE_FONT_FAMILY, ALPINE_NIGHT_RIDE, ALPINE_RADIUS } from '../../../theme/alpineIvory';
import { RIDE_FIELD_FACE } from './RideField';
import {
  leadingProblem,
  rideStatusItems,
  type RideProblem,
  type RideStatusEntry,
  type RideStatusId,
} from './rideStatusItems';

/** Further enlarging would take the room of the numbers; the icons grow together with the text. */
const MAX_SCALE = 1.4;
/** The longest words have to fit a 320 px phone in one line. */
const WORDS_MAX_SCALE = 1.3;
/** Below this width, counted in unscaled text, the words give some room to the battery level. */
const TIGHT_BELOW = 340;
const TIGHT_WORDS_MAX_SCALE = 1.15;
const ICON = 22;
const LINE = 26;

/** Next to the words, the first stays the longest: a warning about GPS, then the battery. */
const STAYS: readonly RideStatusId[] = ['battery', 'gps', 'sending', 'clock'];
const stays = ({ id, problem, calm }: RideStatusEntry) =>
  id === 'gps' && problem && !calm ? -1 : STAYS.indexOf(id);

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

export function useClock(shown: boolean, guard: Guard = unguarded): string {
  const [clock, setClock] = useState(clockNow);
  useWhileShown(shown, 2_000, useMemo(() => guard(() => setClock(clockNow())), [guard]));
  return clock;
}

/**
 * The bar in place of a title (#502): one low row of icons, battery and hour. Words come
 * only with a problem, one at a time, in the place of the quiet icons. The height never
 * changes, so nothing below moves. What does not fit next to the words wraps to a line
 * that is cut off; a screen reader gets everything, and hears only a change for the worse
 * and back, not every new percent or minute.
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
  const { fontScale = 1, width } = useWindowDimensions();
  const measuring = !isPaused && !isStopping;
  const missing = useGpsMissing(measuring, gpsSignal);
  const quality = useGpsQuality(shown && measuring);
  const batteryPct = useBatteryPct(shown);
  const clock = useClock(shown);
  const gps = gpsSignal ? (quality ?? 'on') : missing ? 'none' : 'searching';
  const items = rideStatusItems({ isPaused, isStopping, gps, unsent, unsentPoints, batteryPct, clock }, t);

  const before = useRef<Map<RideStatusId, RideProblem | null> | null>(null);
  useEffect(() => {
    const known = before.current;
    before.current = new Map(known ?? []);
    for (const { id, spoken, problem, silent } of items) {
      const now = problem?.kind ?? null;
      before.current.set(id, now);
      const was = known?.get(id);
      if (was === undefined || was === now) continue;
      if (was === 'gpsSearching' && !now) continue; // found, as expected
      if (silent === 'always' || (silent === 'problem' && problem)) continue;
      AccessibilityInfo.announceForAccessibility(spoken);
    }
  });

  const scale = Math.min(fontScale, MAX_SCALE);
  const ink = night ? ALPINE_NIGHT_RIDE.ink : ALPINE_DAY.ink;
  const alarm = night ? ALPINE_NIGHT_RIDE.chip : ALPINE_DAY_COMPONENT.chip;
  const line = { height: LINE * scale };

  const icon = ({ icon: name, problem, calm, dim }: RideStatusEntry) =>
    name ? (
      <Image
        accessible={false}
        source={RIDE_STATUS_ICONS[name]}
        style={[
          { width: ICON * scale, height: ICON * scale, tintColor: problem && !calm ? alarm.pausedInk : ink },
          dim ? styles.dim : null,
        ]}
      />
    ) : null;
  const small = (item: RideStatusEntry) => (
    <View key={item.id} testID={`ride-status-${item.id}`} style={[styles.item, line]}>
      {icon(item)}
      {item.text ? (
        <AlpineText
          variant="caption"
          maxFontSizeMultiplier={MAX_SCALE}
          color={item.problem ? alarm.pausedInk : ink}
          style={styles.value}
        >
          {item.text}
        </AlpineText>
      ) : null}
    </View>
  );

  const alarmed = { backgroundColor: alarm.pausedFace, borderColor: alarm.pausedInk };
  const lead = leadingProblem(items);
  const rest = items.filter((item) => item !== lead);
  // Recording stays first whatever happens; battery and hour keep their right edge.
  const left = rest.filter(({ id, text }) => id === 'recording' || (!lead && !text));
  // What does not fit goes away from the end, so the battery level stays longer than the rest.
  const right = rest
    .filter((item) => !left.includes(item) && (item.text || item.problem))
    .sort((a, b) => stays(a) - stays(b));
  const tight = width / scale < TIGHT_BELOW;
  return (
    <View
      testID="ride-status"
      accessible
      accessibilityLabel={items.map(({ spoken }) => spoken).join('. ')}
      style={[styles.bar, tight ? styles.barTight : null, night ? RIDE_FIELD_FACE.night : RIDE_FIELD_FACE.day]}
    >
      {left.map(small)}
      {lead ? (
        <View
          testID="ride-status-problem"
          style={[styles.item, styles.problem, line, lead.calm ? styles.calm : alarmed]}
        >
          {tight ? null : icon(lead)}
          <AlpineText
            variant="caption"
            numberOfLines={1}
            maxFontSizeMultiplier={tight ? TIGHT_WORDS_MAX_SCALE : WORDS_MAX_SCALE}
            color={lead.calm ? ink : alarm.pausedInk}
            style={styles.words}
          >
            {(tight && lead.problem!.short) || lead.problem!.words}
          </AlpineText>
        </View>
      ) : null}
      <View testID="ride-status-right" style={[styles.right, line]}>
        {/* Holds the first line, so an item that does not fit goes away whole, not in half. */}
        <View style={[styles.holder, line]} />
        {right.map(small)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderWidth: 2,
    borderRadius: ALPINE_RADIUS.card,
  },
  barTight: { gap: 6, paddingHorizontal: 6 },
  right: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    columnGap: 10,
    overflow: 'hidden',
  },
  holder: { width: 0, marginRight: -10 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  problem: { flexShrink: 1, borderWidth: 1.5, borderRadius: 8, paddingHorizontal: 4 },
  calm: { borderColor: 'transparent' },
  words: { flexShrink: 1, fontFamily: ALPINE_FONT_FAMILY.bold },
  value: { fontVariant: ['tabular-nums'] },
  dim: { opacity: 0.5 },
});
