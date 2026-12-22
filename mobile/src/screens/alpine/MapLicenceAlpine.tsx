import React from 'react';
import { Linking, StyleSheet } from 'react-native';
import { useI18n } from '../../i18n/useI18n';
import { MAP_NOTICE, MAP_SOURCES } from '../../map/mapSources';
import { AlpineText } from '../../presentation/alpine/AlpineText';
import { Row, Rows, SubScreen } from '../../presentation/alpine/AppParts';

/** The notice is Markdown; only headings and list dots are drawn. */
const plain = (line: string) => line.replace(/^#+ /, '').replace(/^- /, '• ').replace(/\*\*|`/g, '');

/** Who the map comes from, with links, and the whole notice that comes with its style. */
export function MapLicenceAlpine({ onBack }: { onBack: () => void }) {
  const { t } = useI18n();
  return (
    <SubScreen testID="map-licence-screen" title={t.appAlpine.mapLicence} onBack={onBack}>
      <AlpineText style={styles.intro}>{t.appAlpine.mapLicenceIntro}</AlpineText>
      <Rows>
        {MAP_SOURCES.map(({ name, url }) => (
          <Row
            key={name}
            testID={`map-source-${name}`}
            label={`© ${name}`}
            detail={url}
            onPress={() => void Linking.openURL(url).catch(() => undefined)}
          />
        ))}
      </Rows>
      {MAP_NOTICE.map((line) => {
        const heading = line.startsWith('#');
        return (
          <AlpineText
            key={line}
            variant={heading ? 'label' : 'body'}
            accessibilityRole={heading ? 'header' : undefined}
            style={styles.paragraph}
          >
            {plain(line)}
          </AlpineText>
        );
      })}
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  intro: { marginBottom: 16 },
  paragraph: { marginBottom: 12 },
});
