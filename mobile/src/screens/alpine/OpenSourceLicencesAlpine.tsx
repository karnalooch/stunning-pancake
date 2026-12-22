import React from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useI18n } from '../../i18n/useI18n';
import { Row } from '../../presentation/alpine/AppParts';
import { AlpineScreen } from '../../presentation/alpine/AlpineScreen';
import { AlpineText } from '../../presentation/alpine/AlpineText';
import { EntryBackRow } from '../../presentation/entry/parts';
import { ALPINE_TITLE_MAX_SCALE } from '../../theme/alpineIvoryParts';

/** Read when a licence screen is first opened, not at the start of the app. */
const licences = (): typeof import('4velo-licences').default => require('4velo-licences');

/** Every library and font in the app; the list is long, so only what is seen is drawn. */
export function OpenSourceLicencesAlpine({ onBack, onOpen }: { onBack: () => void; onOpen: (index: number) => void }) {
  const { t } = useI18n();
  return (
    <AlpineScreen testID="licences-screen" scroll={false} contentStyle={styles.screen}>
      <FlatList
        testID="licences-list"
        data={licences().packages}
        keyExtractor={(item) => `${item.name}@${item.version}`}
        // In the list, so that with large text they scroll away and leave the room to it.
        ListHeaderComponent={
          <>
            <EntryBackRow label={t.auth.backToWelcome} onPress={onBack} />
            <AlpineText variant="title" maxFontSizeMultiplier={ALPINE_TITLE_MAX_SCALE} style={styles.gap}>
              {t.appAlpine.openSourceLicences}
            </AlpineText>
            <AlpineText style={styles.gap}>{t.appAlpine.openSourceLicencesIntro}</AlpineText>
          </>
        }
        ItemSeparatorComponent={Separator}
        renderItem={({ item, index }) => (
          <Row
            testID={`licence-${index}`}
            label={item.name}
            detail={[item.version, item.license].filter(Boolean).join(' · ')}
            onPress={() => onOpen(index)}
          />
        )}
      />
    </AlpineScreen>
  );
}

function Separator() {
  return <View style={styles.separator} />;
}

/** The full text of the licence of one of them, as its authors wrote it. */
export function OpenSourceLicenceAlpine({ index, onBack }: { index: number; onBack: () => void }) {
  const { t } = useI18n();
  const { packages, texts } = licences();
  const item = packages[index];
  if (!item) return null;
  return (
    <AlpineScreen testID="licence-screen" scroll={false} contentStyle={styles.screen}>
      <FlatList
        testID="licence-text"
        // Some texts have hundreds of paragraphs: only what is seen is drawn, and a
        // screen reader takes them one at a time.
        data={item.texts.flatMap((id) => texts[id]!.split(/\n\s*\n/))}
        keyExtractor={(_, at) => String(at)}
        ListHeaderComponent={
          <>
            <EntryBackRow label={t.auth.backToWelcome} onPress={onBack} />
            <AlpineText variant="title" maxFontSizeMultiplier={ALPINE_TITLE_MAX_SCALE} style={styles.gap}>
              {item.name}
            </AlpineText>
            <AlpineText style={styles.gap}>{[item.version, item.license].filter(Boolean).join(' · ')}</AlpineText>
          </>
        }
        renderItem={({ item: paragraph }) => <AlpineText style={styles.gap}>{paragraph}</AlpineText>}
      />
    </AlpineScreen>
  );
}

const styles = StyleSheet.create({
  screen: { paddingVertical: 0 },
  gap: { marginBottom: 12 },
  separator: { height: 10 },
});
