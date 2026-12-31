import React from 'react';
import { Linking, StyleSheet } from 'react-native';
import { useI18n } from '../../i18n/useI18n';
import { AlpineText } from '../../presentation/alpine/AlpineText';
import { Row, Rows, SectionTitle, SubScreen } from '../../presentation/alpine/AppParts';
import { privacyPolicyUrl, supportEmail } from '../../services/contact';

const open = (url: string) => void Linking.openURL(url).catch(() => undefined);

/** What the app stores, who sees it and whom to ask. Also opened before signing in. */
export function PrivacyAlpine({ onBack }: { onBack: () => void }) {
  const { t } = useI18n();
  const copy = t.privacyInfo;
  const email = supportEmail();
  const policy = privacyPolicyUrl();
  const sections = [
    [copy.storedTitle, copy.storedBody],
    [copy.seenTitle, copy.seenBody],
    [copy.zonesTitle, copy.zonesBody],
    [copy.othersTitle, copy.othersBody],
    [copy.keptTitle, copy.keptBody],
    [copy.rightsTitle, copy.rightsBody],
  ] as const;
  return (
    <SubScreen testID="privacy-screen" title={copy.title} onBack={onBack}>
      <AlpineText style={styles.gap}>{copy.intro}</AlpineText>
      {sections.map(([title, body]) => (
        <React.Fragment key={title}>
          <SectionTitle>{title}</SectionTitle>
          <AlpineText style={styles.gap}>{body}</AlpineText>
        </React.Fragment>
      ))}
      <SectionTitle>{copy.contactTitle}</SectionTitle>
      <AlpineText testID="privacy-contact" style={styles.gap}>
        {email ? copy.contactBody : copy.contactMissing}
      </AlpineText>
      <Rows>
        {/* The address itself is on the screen: a phone without a mail app opens nothing. */}
        {email ? (
          <Row testID="privacy-email" label={copy.write} detail={email} onPress={() => open(`mailto:${email}`)} />
        ) : null}
        {policy ? (
          <Row testID="privacy-policy" label={copy.policy} detail={policy} onPress={() => open(policy)} />
        ) : null}
      </Rows>
    </SubScreen>
  );
}

const styles = StyleSheet.create({ gap: { marginBottom: 12 } });
