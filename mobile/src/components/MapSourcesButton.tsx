import React, { type RefObject } from 'react';
import { Linking, Pressable, StyleSheet } from 'react-native';
import type { MapRef } from '@maplibre/maplibre-react-native';
import { useI18n } from '../i18n/useI18n';
import { MAP_SOURCES } from '../map/mapSources';
import { AlpineText } from '../presentation/alpine/AlpineText';
import { ALPINE_DAY } from '../theme/alpineIvory';

const NAMES = MAP_SOURCES.map(({ name }) => name);
/** Opened when the map cannot show its own list of sources. */
const COPYRIGHT_URL = MAP_SOURCES[1].url;

/**
 * Who the map comes from, always visible in its corner; a tap opens the list with links. It takes
 * the place of the map's own button, which is 21 dp wide and shows no names until it is pressed.
 */
export function MapSourcesButton({ map }: { map: RefObject<MapRef | null> }) {
  const { t } = useI18n();
  const open = async () => {
    try {
      await map.current!.showAttribution();
    } catch {
      await Linking.openURL(COPYRIGHT_URL).catch(() => undefined);
    }
  };
  return (
    <Pressable
      testID="map-sources"
      accessibilityRole="button"
      accessibilityLabel={`${t.appAlpine.mapSources}: ${NAMES.join(', ')}`}
      onPress={() => void open()}
      style={styles.button}
    >
      {/* Larger text would take a second line and reach the route; Settings has it in any size. */}
      <AlpineText variant="caption" maxFontSizeMultiplier={1.3} style={styles.label}>
        {NAMES.map((name) => `©\u00a0${name}`).join(' ')}
      </AlpineText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    maxWidth: '100%',
    minWidth: 48,
    minHeight: 48,
    justifyContent: 'flex-end',
    alignItems: 'flex-end',
  },
  label: {
    fontSize: 12.8,
    lineHeight: 12.8 * 1.35,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderTopLeftRadius: 10,
    textAlign: 'right',
    backgroundColor: ALPINE_DAY.bgTop,
  },
});
