import React, { useEffect, useState } from 'react';
// Deprecated in the core, but still there: copying needs no additional package.
import { AccessibilityInfo, Clipboard, StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useI18n } from '../../i18n/useI18n';
import { AlpineButton } from '../../presentation/alpine/AlpineButton';
import { AlpineText } from '../../presentation/alpine/AlpineText';
import { EdgeNotice, Row, Rows, SectionTitle, SubScreen } from '../../presentation/alpine/AppParts';
import type { RideEdgeMessage } from '../../services/apiRetry';
import { describeAppBuild, getAppBuild } from '../../services/appBuild';
import { RiderPreferencesService } from '../../services/RiderPreferencesService';
import { installFix, useAppUpdate } from '../../updates/appUpdate';

/** How long "Copied" stays, so that the next copying can be seen too. */
const COPIED_MS = 3000;

interface SettingsAlpineProps {
  username?: string;
  onBack: () => void;
  onOpenHistory: () => void;
  onOpenGps: () => void;
  gpsRecoveryBusy?: boolean;
  onSendUnsent: () => void;
  /** Opens "Send feedback"; missing during a ride. */
  onReport?: () => void;
  onOpenFontLicences: () => void;
  onOpenLicences: () => void;
  onOpenMapLicence: () => void;
  rideEdgeMessage?: RideEdgeMessage | null;
  onDismissRideEdgeMessage?: () => void;
  onLogout: () => void;
}

/**
 * Settings in the new look: what is needed to record, send and view a ride, and
 * what changes the app on this phone. The rest of the old Settings waits for a design.
 */
export function SettingsAlpine(props: SettingsAlpineProps) {
  const { t, locale, toggleLocale } = useI18n();
  const copy = t.appAlpine;
  const [haptics, setHaptics] = useState(RiderPreferencesService.isHapticsEnabled());
  const [voiceCues, setVoiceCues] = useState(RiderPreferencesService.isVoiceCuesEnabled());
  /** Number of the last copying; 0 when its answer is gone. */
  const [copied, setCopied] = useState(0);
  const build = getAppBuild();
  const { fix, step, rideOpen } = useAppUpdate();
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(0), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);
  const onOff = (on: boolean) => (on ? t.settings.on : t.settings.off);

  return (
    <SubScreen testID="settings-screen" title={t.settings.title} onBack={props.onBack}>
      <SectionTitle>{copy.rides}</SectionTitle>
      <Rows>
        <Row testID="settings-history" label={copy.history} detail={copy.historyHint} onPress={props.onOpenHistory} />
        <Row testID="settings-gps" label={copy.gps} detail={copy.gpsHint} onPress={props.onOpenGps} />
      </Rows>
      <EdgeNotice message={props.rideEdgeMessage} onDismiss={props.onDismissRideEdgeMessage} />
      <Rows>
        <AlpineButton
          testID="settings-send-unsent"
          tone="secondary"
          arrow={false}
          label={props.gpsRecoveryBusy ? copy.sending : copy.sendUnsent}
          busy={props.gpsRecoveryBusy}
          onPress={props.onSendUnsent}
        />
      </Rows>

      <SectionTitle>{copy.app}</SectionTitle>
      <Rows>
        <Row
          testID="settings-voice-cues"
          label={t.settings.voiceCues}
          value={onOff(voiceCues)}
          checked={voiceCues}
          onPress={() => {
            RiderPreferencesService.setVoiceCuesEnabled(!voiceCues);
            setVoiceCues(!voiceCues);
          }}
        />
        <Row
          testID="settings-haptics"
          label={t.settings.haptics}
          value={onOff(haptics)}
          checked={haptics}
          onPress={() => {
            RiderPreferencesService.setHapticsEnabled(!haptics);
            setHaptics(!haptics);
            if (!haptics) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
          }}
        />
        <Row
          testID="settings-language"
          label={t.common.language}
          value={locale === 'pl' ? t.common.polish : t.common.english}
          onPress={toggleLocale}
        />
      </Rows>

      <SectionTitle>{copy.about}</SectionTitle>
      <Rows>
        {fix === null ? null : (
          <Row
            testID="settings-fix"
            label={step === 'downloading' ? t.appUpdate.downloading : t.appUpdate.available}
            detail={rideOpen ? t.appUpdate.afterRide : t.appUpdate.restartHint}
            value={rideOpen || step !== 'idle' ? undefined : t.appUpdate.install}
            onPress={rideOpen || step !== 'idle' ? undefined : () => void installFix()}
          />
        )}
        <Row
          testID="settings-report"
          label={t.feedback.title}
          detail={props.onReport ? t.feedback.entryHint : t.feedback.afterRide}
          onPress={props.onReport}
        />
        <Row
          testID="settings-build"
          label={`${copy.version} ${build.version ?? '—'}`}
          detail={[
            build.number === undefined ? null : `${copy.buildNumber}: ${build.number}`,
            `${copy.patch}: ${build.patch ?? copy.noPatch}`,
            build.sha ? `${copy.buildCode}: ${build.sha}` : null,
          ]
            .filter(Boolean)
            .join('\n')}
          value={copied ? copy.copied : copy.copy}
          onPress={() => {
            Clipboard.setString(describeAppBuild(build, copy.patch));
            setCopied((n) => n + 1);
            AccessibilityInfo.announceForAccessibility(copy.copied);
          }}
        />
        <Row testID="settings-map-licence" label={copy.mapLicence} onPress={props.onOpenMapLicence} />
        <Row testID="settings-font-licences" label={copy.fontLicences} onPress={props.onOpenFontLicences} />
        <Row testID="settings-licences" label={copy.openSourceLicences} onPress={props.onOpenLicences} />
      </Rows>

      <SectionTitle>{copy.account}</SectionTitle>
      {props.username ? <AlpineText style={styles.user}>{`${copy.signedInAs} ${props.username}`}</AlpineText> : null}
      <AlpineButton
        testID="profile-logout-button"
        tone="secondary"
        arrow={false}
        label={t.common.logout}
        onPress={props.onLogout}
      />
    </SubScreen>
  );
}

const styles = StyleSheet.create({ user: { marginBottom: 9.6 } });
