import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useI18n } from '../../i18n/useI18n';
import { AlpineButton } from '../../presentation/alpine/AlpineButton';
import { AlpineScreen } from '../../presentation/alpine/AlpineScreen';
import { AlpineText } from '../../presentation/alpine/AlpineText';
import { EntryBackRow, EntryLogo } from '../../presentation/entry/parts';
import { ALPINE_DAY } from '../../theme/alpineIvory';
import { ALPINE_ENTRY, ALPINE_TITLE_MAX_SCALE } from '../../theme/alpineIvoryParts';

/**
 * The one screen for every part of the app that has no ALPINE IVORY design yet.
 * Never a dead end: Settings holds everything needed to record, send and view rides.
 */
export function InPreparation({
  name,
  onOpenSettings,
  onBack,
}: {
  /** What the rider was going to. */
  name: string;
  onOpenSettings: () => void;
  /** Absent on a tab: the tab bar is the way out. */
  onBack?: () => void;
}) {
  const { t } = useI18n();
  return (
    <AlpineScreen testID="in-preparation" contentStyle={styles.page}>
      {onBack ? (
        <EntryBackRow label={t.auth.backToWelcome} onPress={onBack} />
      ) : (
        <View style={styles.header}>
          <EntryLogo width={150} />
        </View>
      )}
      <AlpineText variant="label" color={ALPINE_DAY.label} style={styles.name}>
        {name}
      </AlpineText>
      <AlpineText variant="title" maxFontSizeMultiplier={ALPINE_TITLE_MAX_SCALE}>
        {t.appAlpine.preparationTitle}
      </AlpineText>
      <AlpineText style={styles.body}>{t.appAlpine.preparationBody}</AlpineText>
      <AlpineButton
        label={t.settings.title}
        tone="secondary"
        onPress={onOpenSettings}
        testID="in-preparation-settings"
      />
    </AlpineScreen>
  );
}

const styles = StyleSheet.create({
  page: { paddingTop: 0 },
  header: { minHeight: 56, justifyContent: 'center', marginBottom: 8 },
  name: { ...ALPINE_ENTRY.eyebrow, lineHeight: 17.28, textTransform: 'uppercase', marginBottom: 10 },
  body: { marginTop: 12, marginBottom: 20 },
});
