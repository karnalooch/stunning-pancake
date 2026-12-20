import React from 'react';
import { ScrollView, StatusBar, StyleSheet, View } from 'react-native';
import { useI18n } from '../../i18n/useI18n';
import { ALPINE_DAY, ALPINE_DAY_COMPONENT } from '../../theme/alpineIvory';
import { ALPINE_TITLE_LINE_HEIGHT } from '../../theme/alpineIvoryParts';
import { AlpineText } from '../alpine/AlpineText';
import { alpineGradient } from '../alpine/styleHelpers';
import { EntryLogo, EntryNotice, EntryTitle, useEntryLayout } from './parts';

/** Shown by ErrorBoundary, outside every provider: it may only use plain React Native and constants. */
export function CrashScreen({ details }: { details: string }) {
  const { t } = useI18n();
  const { column, side } = useEntryLayout();
  return (
    <ScrollView
      testID="crash-screen"
      style={styles.root}
      contentContainerStyle={[styles.content, { paddingHorizontal: side }]}
    >
      <StatusBar barStyle="dark-content" />
      <EntryLogo width={column * 0.53} style={styles.logo} />
      <View style={styles.middle}>
        <EntryNotice error>
          {/* "Something" still fits in one line at 360 dp. */}
          <EntryTitle maxFontSizeMultiplier={1.7} style={styles.title}>
            {t.entry.crashTitle}
          </EntryTitle>
          <AlpineText style={styles.body}>{t.entry.crashBody}</AlpineText>
          <AlpineText selectable style={styles.details}>
            {`${t.entry.crashDetails} ${details}`}
          </AlpineText>
        </EntryNotice>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: ALPINE_DAY.bgTop, ...alpineGradient(ALPINE_DAY_COMPONENT.screenFace) },
  content: { flexGrow: 1, paddingTop: 48, paddingBottom: 64 },
  logo: { alignSelf: 'center' },
  middle: { flexGrow: 1, justifyContent: 'center', paddingVertical: 24 },
  title: { fontSize: 28.8, lineHeight: 28.8 * ALPINE_TITLE_LINE_HEIGHT, letterSpacing: -1.15, marginVertical: 6.4 },
  body: { marginTop: 12 },
  details: { fontSize: 14.08, lineHeight: 19, marginTop: 12, marginBottom: 6.4 },
});
