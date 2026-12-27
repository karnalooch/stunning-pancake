/**
 * The words and vibrations of following a route (#933, A0-2). It has a boundary of its own: what
 * fails here takes this bar away and leaves the numbers, the buttons and the recording alone.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { useRouteGuide } from '../../../hooks/useRouteGuide';
import { useI18n } from '../../../i18n/useI18n';
import { AlpineText } from '../../../presentation/alpine/AlpineText';
import type { GuideEvent, GuideState, PreparedRoute } from '../../../ride/routeGuide';
import { errorName } from '../../../services/appError';
import { HapticService } from '../../../services/HapticService';
import { VoiceCueService } from '../../../services/VoiceCueService';
import { ALPINE_DAY, ALPINE_NIGHT_RIDE } from '../../../theme/alpineIvory';
import { formatKm } from '../../../utils/activityFormat';

/** How long "back on the route" stays. */
const BACK_SHOWN_MS = 15_000;

interface Props {
  /** `guideKey` of the ride. */
  ride: string;
  route: PreparedRoute;
  /** False on pause and after STOP: nothing is counted or told. */
  running: boolean;
  night: boolean;
}

function Bar({ ride, route, running, night }: Props) {
  const { t, locale } = useI18n();
  const copy = t.routeGuide;
  const [back, setBack] = useState(false);
  const offWords = useCallback(
    (distanceM: number | null) => copy.off.replace('{m}', String(Math.round((distanceM ?? 0) / 10) * 10)),
    [copy],
  );
  const onEvent = useCallback(
    (event: NonNullable<GuideEvent>, state: GuideState) => {
      const words = event === 'left' ? offWords(state.distanceM) : copy.back;
      setBack(event === 'returned');
      HapticService.trigger(event === 'left' ? 'route_left' : 'route_back');
      void VoiceCueService.speak(words); // silent unless the rider turned the voice on
      AccessibilityInfo.announceForAccessibility(words);
    },
    [copy, offWords],
  );
  const { state, failed } = useRouteGuide(ride, route, running, onEvent);

  useEffect(() => {
    if (!back) return undefined;
    const wait = setTimeout(() => setBack(false), BACK_SHOWN_MS);
    return () => clearTimeout(wait);
  }, [back]);

  if (failed) return null;
  const ink = night ? ALPINE_NIGHT_RIDE.ink : ALPINE_DAY.ink;
  const remaining = state.remainingM === null ? null : copy.remaining.replace('{km}', formatKm(state.remainingM, locale));
  const first = state.off ? offWords(state.distanceM) : back ? copy.back : null;
  return (
    <View testID="route-guide" style={[styles.bar, { borderColor: ink }]}>
      {first ? (
        <AlpineText testID="route-guide-state" color={ink} style={styles.state} maxFontSizeMultiplier={1.4}>
          {first}
        </AlpineText>
      ) : null}
      <AlpineText testID="route-guide-remaining" color={ink} maxFontSizeMultiplier={1.4}>
        {remaining ?? copy.waiting}
      </AlpineText>
    </View>
  );
}

class Boundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.warn('[ROUTE] guidance off', errorName(error));
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function RouteGuideBar(props: Props) {
  return (
    <Boundary>
      <Bar {...props} />
    </Boundary>
  );
}

const styles = StyleSheet.create({
  bar: { marginTop: 10, borderWidth: 2, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 6 },
  state: { fontWeight: '700' },
});
