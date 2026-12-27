/**
 * The route to follow, on Start (#933, A0-2): load a GPX file, see its name, remove it. Nothing of
 * it while a ride is open on this phone, of whoever: the file window puts the app in the background.
 */
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useI18n } from '../../i18n/useI18n';
import { AlpineButton } from '../../presentation/alpine/AlpineButton';
import { AlpineText } from '../../presentation/alpine/AlpineText';
import { errorName } from '../../services/appError';
import { getOpenRideState } from '../../services/GpsSyncManager';
import { pickGuideRoute, type RoutePickResult } from '../../services/guideRoutePick';
import { clearGuideRoute, loadGuideRoute } from '../../services/guideRouteStore';

type Refusal = Exclude<RoutePickResult, 'saved' | 'cancelled' | 'disabled'>;

export function RouteFileCard() {
  const { t } = useI18n();
  const copy = t.routeGuide;
  /** Null: none kept. */
  const [kept, setKept] = useState<{ name: string | null } | null>(null);
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const mounted = useRef(true);

  const read = async () => {
    const route = await loadGuideRoute();
    if (mounted.current) setKept(route && { name: route.name });
  };

  useEffect(() => {
    mounted.current = true;
    void read();
    return () => {
      mounted.current = false;
    };
  }, []);

  if (getOpenRideState() !== null) return null;

  const run = async (work: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await work();
      await read();
    } catch (error) {
      console.warn('[ROUTE] file action failed', errorName(error));
      if (mounted.current) setRefusal('unreadable');
    } finally {
      busyRef.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  const pick = () =>
    run(async () => {
      setRefusal(null);
      const result = await pickGuideRoute();
      if (!mounted.current || result === 'cancelled' || result === 'saved' || result === 'disabled') return;
      setRefusal(result);
    });
  const remove = () =>
    run(async () => {
      setRefusal(null);
      await clearGuideRoute();
    });

  return (
    <View testID="start-route" style={styles.box}>
      {kept ? (
        <AlpineText testID="start-route-name">{copy.loaded.replace('{name}', kept.name ?? copy.unnamed)}</AlpineText>
      ) : null}
      {refusal ? (
        <AlpineText testID="start-route-refusal" accessibilityRole="alert">
          {copy.refusals[refusal]}
        </AlpineText>
      ) : null}
      <AlpineButton
        testID="start-route-load"
        tone="secondary"
        busy={busy}
        label={busy ? copy.loading : kept ? copy.replace : copy.load}
        onPress={() => void pick()}
      />
      {kept ? (
        <AlpineButton testID="start-route-remove" tone="secondary" label={copy.remove} onPress={() => void remove()} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 8 },
});
