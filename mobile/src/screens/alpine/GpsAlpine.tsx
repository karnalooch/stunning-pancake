import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, StyleSheet } from 'react-native';
import * as Location from 'expo-location';
import { useI18n } from '../../i18n/useI18n';
import { AlpineButton } from '../../presentation/alpine/AlpineButton';
import { AlpineText } from '../../presentation/alpine/AlpineText';
import { EdgeNotice, ErrorNotice, LoadingNotice, Row, Rows, SubScreen } from '../../presentation/alpine/AppParts';
import { EntryNotice } from '../../presentation/entry/parts';
import type { RideEdgeMessage } from '../../services/apiRetry';
import { getGpsSyncStatus, isRideTrackingActive, isTrackingRecoveryPending } from '../../services/GpsSyncManager';

async function readChecks() {
  const [foreground, background, running] = await Promise.all([
    Location.getForegroundPermissionsAsync(),
    Location.getBackgroundPermissionsAsync(),
    Location.hasStartedLocationUpdatesAsync('BACKGROUND_LOCATION_TASK'),
  ]);
  return {
    foreground: foreground.status === 'granted',
    background: background.status === 'granted',
    running,
    riding: isRideTrackingActive(),
    sync: getGpsSyncStatus(),
    overdue: isTrackingRecoveryPending(),
  };
}

/** GPS and permissions: the checks of `GpsDiagnosticsScreen` in plain words. */
export function GpsAlpine({
  onBack,
  gpsRecoveryBusy = false,
  onSendUnsent,
  rideEdgeMessage,
  onDismissRideEdgeMessage,
}: {
  onBack: () => void;
  gpsRecoveryBusy?: boolean;
  onSendUnsent: () => void;
  rideEdgeMessage?: RideEdgeMessage | null;
  onDismissRideEdgeMessage?: () => void;
}) {
  const { t, locale } = useI18n();
  const copy = t.gpsAlpine;
  const [checks, setChecks] = useState<Awaited<ReturnType<typeof readChecks>> | 'loading' | 'error'>('loading');
  const refresh = useCallback(() => readChecks().then(setChecks, () => setChecks('error')), []);

  // On opening, and again when sending has ended.
  useEffect(() => {
    if (!gpsRecoveryBusy) void refresh();
  }, [gpsRecoveryBusy, refresh]);

  // The rider comes back from the phone settings.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  const known = typeof checks === 'string' ? null : checks;
  const paused = known?.sync.ingestPaused
    ? `${copy.pausedUntil} ${new Date(known.sync.pauseUntil).toLocaleTimeString(locale === 'pl' ? 'pl-PL' : 'en-GB', {
        hour: '2-digit',
        minute: '2-digit',
      })}`
    : null;
  // With no points left the end of a ride can still wait.
  const waiting = known?.sync.pendingPoints
    ? `${copy.waitingPoints}: ${known.sync.pendingPoints}`
    : known?.overdue
      ? copy.waitingEnd
      : copy.nothingWaits;

  return (
    <SubScreen testID="gps-screen" title={t.appAlpine.gps} onBack={onBack}>
      {checks === 'loading' ? (
        <LoadingNotice />
      ) : checks === 'error' ? (
        <ErrorNotice title={copy.error} onRetry={() => void refresh()} />
      ) : (
        <>
          {checks.foreground && checks.background ? null : (
            <EntryNotice error style={styles.notice}>
              <AlpineText variant="label">{copy.permissionTitle}</AlpineText>
              <AlpineText style={styles.noticeBody}>{copy.permissionBody}</AlpineText>
              <AlpineButton
                testID="gps-open-phone-settings"
                label={copy.openPhoneSettings}
                tone="secondary"
                arrow={false}
                onPress={() => void Linking.openSettings()}
              />
            </EntryNotice>
          )}
          <Rows>
            <Row label={copy.foreground} value={checks.foreground ? copy.allowed : copy.notAllowed} />
            <Row label={copy.background} value={checks.background ? copy.allowed : copy.notAllowed} />
            <Row
              label={copy.recording}
              value={checks.running ? copy.working : checks.riding ? copy.notWorking : copy.noRide}
            />
            <Row testID="gps-sending" label={copy.sending} detail={[paused, waiting].filter(Boolean).join('. ')} />
          </Rows>
        </>
      )}
      <Rows>
        <AlpineButton testID="gps-refresh" label={copy.refresh} arrow={false} onPress={() => void refresh()} />
      </Rows>
      <EdgeNotice message={rideEdgeMessage} onDismiss={onDismissRideEdgeMessage} />
      <Rows>
        <AlpineButton
          testID="gps-send-unsent"
          tone="secondary"
          arrow={false}
          label={gpsRecoveryBusy ? t.appAlpine.sending : t.appAlpine.sendUnsent}
          busy={gpsRecoveryBusy}
          onPress={onSendUnsent}
        />
      </Rows>
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  notice: { marginBottom: 12 },
  noticeBody: { marginBottom: 9.6 },
});
