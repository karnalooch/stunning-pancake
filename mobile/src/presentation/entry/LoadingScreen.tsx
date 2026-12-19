import React from 'react';
import { StatusBar, StyleSheet, View } from 'react-native';
import { useI18n } from '../../i18n/useI18n';
import { ALPINE_DAY } from '../../theme/alpineIvory';
import { ALPINE_ENTRY } from '../../theme/alpineIvoryParts';
import { EntryLogo, EntryProgress } from './parts';

/**
 * The only loading screen: fonts, the session check and an update download. It continues
 * the system splash (same logo, size, place and background in app.config.js), so it belongs
 * to the build and does not follow the presentation switch.
 */
export function LoadingScreen({ updating = false }: { updating?: boolean }) {
  const { t } = useI18n();
  return (
    <View testID="loading-screen" style={styles.root}>
      <StatusBar barStyle="dark-content" />
      <EntryLogo width={ALPINE_ENTRY.splashLogoWidth} />
      <View style={styles.status}>
        <EntryProgress text={updating ? t.entry.downloadingUpdate : t.common.loading} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: ALPINE_DAY.bgTop },
  status: { position: 'absolute', top: '50%', left: '6%', right: '6%', marginTop: 52, alignItems: 'center' },
});
