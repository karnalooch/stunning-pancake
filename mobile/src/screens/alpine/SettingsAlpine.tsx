import React, { useEffect, useState } from 'react';
// Deprecated in the core, but still there: copying needs no additional package.
import { AccessibilityInfo, Clipboard, StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';
import { LayoutNotice } from '../../components/ride/layoutEditor/LayoutNotice';
import { useI18n } from '../../i18n/useI18n';
import { allowMapAgain, mapState } from '../../map/mapCrashGuard';
import { setKeepScreenOn, useKeepScreenOnChoice } from '../../map/keepScreenOn';
import { setMapsOn, useMapsSwitch } from '../../map/mapsSwitch';
import { AlpineButton } from '../../presentation/alpine/AlpineButton';
import { AlpineText } from '../../presentation/alpine/AlpineText';
import { EntryNotice } from '../../presentation/entry/parts';
import { EdgeNotice, Row, Rows, SectionTitle, SubScreen } from '../../presentation/alpine/AppParts';
import { RIDE_GRID_ENABLED, RIDE_MAP_ENABLED } from '../../ride/rideViews';
import { setSimpleRide, useSimpleRide } from '../../ride/simpleRide';
import type { RideEdgeMessage } from '../../services/apiRetry';
import { describeAppBuild, getAppBuild } from '../../services/appBuild';
import { getOpenRideState } from '../../services/GpsSyncManager';
import { RiderPreferencesService } from '../../services/RiderPreferencesService';
import { ALPINE_NIGHT_RIDE } from '../../theme/alpineIvory';
import { installFix, useAppUpdate } from '../../updates/appUpdate';
import { LogoutSheet, readLogoutWarning, type LogoutWarning } from './LogoutSheet';

/** How long "Copied" stays, so that the next copying can be seen too. */
const COPIED_MS = 3000;

interface RideSettingsProps {
  /** History and GPS are left out of the Settings opened from a ride. */
  onOpenHistory?: () => void;
  onOpenGps?: () => void;
  /**
   * Missing while a ride is on and not paused: the layout and the simple ride screen cannot be
   * changed then, and their rows say when it can be done.
   */
  onOpenRideLayout?: () => void;
}

interface SettingsAlpineProps extends RideSettingsProps {
  onOpenHistory: () => void;
  onOpenGps: () => void;
  username?: string;
  onBack: () => void;
  gpsRecoveryBusy?: boolean;
  onSendUnsent: () => void;
  rideEdgeMessage?: RideEdgeMessage | null;
  onDismissRideEdgeMessage?: () => void;
  /** Opens "Send feedback"; missing during a ride. */
  onReport?: () => void;
  onOpenFontLicences: () => void;
  onOpenLicences: () => void;
  onOpenMapLicence: () => void;
  onOpenPrivacy?: () => void;
  /** Screens about the account; missing during a ride, as `onReport`. */
  onChangePassword?: () => void;
  onOpenZones?: () => void;
  onDeleteAccount?: () => void;
  onLogout: () => void;
}

function RideSettings({ night = false, ...props }: RideSettingsProps & { night?: boolean }) {
  const { t } = useI18n();
  const copy = t.appAlpine;
  const simple = useSimpleRide((state) => state.on);
  const canChange = !!props.onOpenRideLayout;
  return (
    <>
      <SectionTitle color={night ? ALPINE_NIGHT_RIDE.ink : undefined}>{copy.rides}</SectionTitle>
      <Rows>
        {props.onOpenHistory ? (
          <Row night={night} testID="settings-history" label={copy.history} detail={copy.historyHint} onPress={props.onOpenHistory} />
        ) : null}
        {props.onOpenGps ? (
          <Row night={night} testID="settings-gps" label={copy.gps} detail={copy.gpsHint} onPress={props.onOpenGps} />
        ) : null}
        {RIDE_GRID_ENABLED ? (
          <Row
            night={night}
            testID="settings-ride-layout"
            label={t.rideLayout.title}
            detail={props.onOpenRideLayout ? t.rideLayout.settingsHint : t.rideLayout.notWhileMoving}
            onPress={props.onOpenRideLayout}
          />
        ) : null}
        {RIDE_GRID_ENABLED ? (
          <Row
            night={night}
            testID="settings-simple-ride"
            label={t.rideLayout.simple}
            detail={canChange ? t.rideLayout.simpleHint : t.rideLayout.simpleLocked}
            value={simple ? t.settings.on : t.settings.off}
            checked={simple}
            onPress={canChange ? () => setSimpleRide(!simple) : undefined}
          />
        ) : null}
      </Rows>
      {/* Without a ride there is no ride screen to say that the editor failed. */}
      {RIDE_GRID_ENABLED ? <LayoutNotice rideId={null} shown night={night} /> : null}
    </>
  );
}

/**
 * The way to turn the map of the ride screen on again before the next ride (M3, #719). Only
 * after a crash, and only when the phone certainly has no open ride: a state that cannot be read
 * counts as a ride.
 */
function MapAgainRow() {
  const { t } = useI18n();
  const [, setAsked] = useState(0);
  if (getOpenRideState() !== null || mapState(null) !== 'manual') return null;
  return (
    <Row
      testID="settings-map-again"
      label={t.rideMap.again}
      detail={t.rideMap.settingsDetail}
      onPress={() => {
        if (getOpenRideState() === null && allowMapAgain(null)) {
          AccessibilityInfo.announceForAccessibility(t.maps.turnedOn);
        }
        setAsked((n) => n + 1);
      }}
    />
  );
}

/**
 * Only the part about rides, opened from a paused ride: no account and no signing out there, and
 * no sending by hand. In the colours the ride screen has at that time.
 */
export function RideSettingsAlpine({
  onBack,
  ...props
}: Pick<RideSettingsProps, 'onOpenRideLayout'> & { onBack: () => void; night: boolean }) {
  const { t } = useI18n();
  return (
    <SubScreen testID="ride-settings-screen" title={t.settings.title} onBack={onBack} night={props.night}>
      <RideSettings {...props} />
    </SubScreen>
  );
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
  const mapsOn = useMapsSwitch((s) => s.on);
  const keepScreenOn = useKeepScreenOnChoice((s) => s.on);
  const mapsOffNotSaved = useMapsSwitch((s) => s.offNotSaved);
  // Read aloud in so many words: a region that appears together with its text is not always announced.
  useEffect(() => {
    if (mapsOffNotSaved) AccessibilityInfo.announceForAccessibility(t.maps.offNotSaved);
  }, [mapsOffNotSaved, t.maps.offNotSaved]);
  /** Number of the last copying; 0 when its answer is gone. */
  const [copied, setCopied] = useState(0);
  /** The question before signing out, with what was read when it was opened. */
  const [leaving, setLeaving] = useState<{ warning: LogoutWarning } | null>(null);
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
      <RideSettings {...props} />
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

      <SectionTitle>{t.maps.title}</SectionTitle>
      <Rows>
        <Row
          testID="settings-maps"
          label={t.maps.title}
          detail={t.maps.settingsHint}
          value={onOff(mapsOn)}
          checked={mapsOn}
          onPress={() => setMapsOn(!mapsOn)}
        />
        {RIDE_MAP_ENABLED && mapsOn ? <MapAgainRow /> : null}
        {mapsOffNotSaved ? (
          <EntryNotice error live={false} testID="settings-maps-unsaved">
            <AlpineText>{t.maps.offNotSaved}</AlpineText>
          </EntryNotice>
        ) : null}
        {/* Only where the ride screen can draw a map at all. */}
        {RIDE_GRID_ENABLED && RIDE_MAP_ENABLED ? (
          <Row
            testID="settings-keep-screen-on"
            label={t.maps.keepScreenOn}
            detail={t.maps.keepScreenOnHint}
            value={onOff(keepScreenOn)}
            checked={keepScreenOn}
            onPress={() => setKeepScreenOn(!keepScreenOn)}
          />
        ) : null}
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
        {props.onOpenPrivacy ? (
          <Row testID="settings-privacy" label={t.privacyInfo.title} detail={t.privacyInfo.hint} onPress={props.onOpenPrivacy} />
        ) : null}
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
      <Rows>
        <Row
          testID="settings-password"
          label={t.password.title}
          detail={props.onChangePassword ? undefined : t.feedback.afterRide}
          onPress={props.onChangePassword}
        />
        <Row
          testID="settings-zones"
          label={t.zones.title}
          detail={props.onOpenZones ? t.zones.hint : t.feedback.afterRide}
          onPress={props.onOpenZones}
        />
        <Row
          testID="settings-delete-account"
          label={t.deletion.title}
          detail={props.onDeleteAccount ? t.deletion.hint : t.feedback.afterRide}
          onPress={props.onDeleteAccount}
        />
      </Rows>
      <AlpineButton
        testID="profile-logout-button"
        tone="secondary"
        arrow={false}
        label={t.common.logout}
        onPress={() => setLeaving({ warning: readLogoutWarning() })}
      />
      {leaving ? (
        <LogoutSheet warning={leaving.warning} onClose={() => setLeaving(null)} onLogout={props.onLogout} />
      ) : null}
    </SubScreen>
  );
}

const styles = StyleSheet.create({ user: { marginBottom: 9.6 } });
