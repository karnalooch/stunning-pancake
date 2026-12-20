import React from 'react';
import { StyleSheet } from 'react-native';
import { useI18n } from '../../i18n/useI18n';
import { AlpineText } from '../../presentation/alpine/AlpineText';
import { Row, Rows, SubScreen } from '../../presentation/alpine/AppParts';
import { FONT_LICENCES, OPEN_FONT_LICENCE } from '../../services/fontLicences';

/** PREAMBLE, DEFINITIONS and so on. */
const isHeading = (paragraph: string) => paragraph === paragraph.toUpperCase() && paragraph.length < 40;

/** The fonts in the app, their authors and the licence they all have (#529). */
export function FontLicencesAlpine({ onBack }: { onBack: () => void }) {
  const { t } = useI18n();
  return (
    <SubScreen testID="font-licences-screen" title={t.appAlpine.fontLicences} onBack={onBack}>
      <AlpineText style={styles.intro}>{t.appAlpine.fontLicencesIntro}</AlpineText>
      <Rows>
        {FONT_LICENCES.map(({ name, copyright }) => (
          <Row key={name} label={name} detail={copyright} />
        ))}
      </Rows>
      {OPEN_FONT_LICENCE.map((paragraph) => (
        <AlpineText
          key={paragraph}
          variant={isHeading(paragraph) ? 'label' : 'body'}
          accessibilityRole={isHeading(paragraph) ? 'header' : undefined}
          style={styles.paragraph}
        >
          {paragraph}
        </AlpineText>
      ))}
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  intro: { marginBottom: 16 },
  paragraph: { marginBottom: 12 },
});
