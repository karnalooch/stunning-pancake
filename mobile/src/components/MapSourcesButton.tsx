import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { useI18n } from '../i18n/useI18n';
import { MAP_SOURCES } from '../map/mapSources';
import type { RootStackParamList } from '../navigation/types';
import { AlpineText } from '../presentation/alpine/AlpineText';
import { unguarded, type Guard } from '../ride/guard';
import { ALPINE_DAY, ALPINE_NIGHT_RIDE } from '../theme/alpineIvory';

const NAMES = MAP_SOURCES.map(({ name }) => name);

/**
 * Who the map comes from, always visible in its corner; a tap opens "Map sources and licence",
 * which has the links also offline. The map's own button is not used: it is 21 dp wide, shows
 * no names until it is pressed, and its list has links only when the source gives them as HTML.
 */
export function MapSourcesButton({ night = false, guard = unguarded }: { night?: boolean; guard?: Guard }) {
  const { t } = useI18n();
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  return (
    <Pressable
      testID="map-sources"
      accessibilityRole="button"
      accessibilityLabel={`${t.appAlpine.mapSources}: ${NAMES.join(', ')}`}
      onPress={guard(() => navigation.navigate('MapLicence'))}
      style={styles.button}
    >
      {/* Larger text would take a second line and reach the route; Settings has it in any size. */}
      <AlpineText
        variant="caption"
        color={night ? ALPINE_NIGHT_RIDE.ink : undefined}
        maxFontSizeMultiplier={1.3}
        style={[styles.label, night ? styles.labelNight : null]}
      >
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
  labelNight: { backgroundColor: ALPINE_NIGHT_RIDE.speedFace },
});
