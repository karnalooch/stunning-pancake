import React from 'react';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { useI18n } from '../i18n/useI18n';
import { setMapsOn } from '../map/mapsSwitch';
import { AlpineButton } from '../presentation/alpine/AlpineButton';
import { AlpineText } from '../presentation/alpine/AlpineText';
import { AlpineTile } from '../presentation/alpine/AlpineTile';
import { unguarded, type Guard } from '../ride/guard';
import { ALPINE_TODAY } from '../theme/alpineIvoryParts';

/** One tap turns on every map; the reason has to stand above it. */
export function TurnMapsOn({ night = false, guard = unguarded }: { night?: boolean; guard?: Guard }) {
  const { t } = useI18n();
  const turnOn = () => {
    setMapsOn(true);
    AccessibilityInfo.announceForAccessibility(t.maps.turnedOn);
  };
  return <AlpineButton testID="maps-turn-on" tone="ride" night={night} label={t.maps.turnOn} onPress={guard(turnOn)} />;
}

/** In the place of a map while the maps are off (MAPA-JAZDA-01, `03`). */
export function MapsOff() {
  const { t } = useI18n();
  return (
    <AlpineTile testID="maps-off" style={styles.tile}>
      <AlpineText variant="label" accessibilityRole="header" style={styles.title}>
        {t.maps.offTitle}
      </AlpineText>
      <AlpineText style={styles.text}>{t.maps.offBody}</AlpineText>
      <TurnMapsOn />
    </AlpineTile>
  );
}

const styles = StyleSheet.create({
  tile: { alignItems: 'center', justifyContent: 'center', gap: 10 },
  title: { ...ALPINE_TODAY.heading, textAlign: 'center' },
  text: { textAlign: 'center' },
});
