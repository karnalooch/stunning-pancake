import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';
import * as Location from 'expo-location';
import { useI18n } from '../../i18n/useI18n';
import { AlpineButton } from '../../presentation/alpine/AlpineButton';
import { AlpineText } from '../../presentation/alpine/AlpineText';
import { EdgeNotice, ErrorNotice, LoadingNotice, Row, Rows, SectionTitle, SubScreen } from '../../presentation/alpine/AppParts';
import { EntryNotice } from '../../presentation/entry/parts';
import type { RideEdgeMessage } from '../../services/apiRetry';
import { getGpsSyncStatus, isRideTrackingActive, isTrackingRecoveryPending } from '../../services/GpsSyncManager';
import {
  checkBattery,
  checkNotifications,
  openAppSettings,
  openNotificationSettings,
  phoneBrand,
  precisionOf,
} from '../../services/phoneRideChecks';

async function readChecks() {
  const [foreground, background, running, battery, notifications] = await Promise.all([
    Location.getForegroundPermissionsAsync(),
    Location.getBackgroundPermissionsAsync(),
    Location.hasStartedLocationUpdatesAsync('BACKGROUND_LOCATION_TASK'),
    checkBattery(),
    checkNotifications(),
  ]);
  return {
    foreground: foreground.status === 'granted',
    background: background.status === 'granted',
    precise: precisionOf(foreground),
    running,
    battery,
    notifications,
    riding: isRideTrackingActive(),
    sync: getGpsSyncStatus(),
    overdue: isTrackingRecoveryPending(),
  };
}

/** A setting that is not as a ride needs it, with the way to change it. */
function Problem({
  id,
  title,
  body,
  where,
  error = false,
  open,
}: {
  id: string;
  title: string;
  body: string;
  /** Where to look for it when the phone does not open its settings. */
  where: string;
  error?: boolean;
  open: () => Promise<boolean>;
}) {
  const copy = useI18n().t.gpsAlpine;
  const [cannotOpen, setCannotOpen] = useState(false);
  return (
    <EntryNotice error={error} testID={id} style={styles.notice}>
      <AlpineText variant="label">{title}</AlpineText>
      <AlpineText style={styles.noticeBody}>{body}</AlpineText>
      {cannotOpen ? (
        <AlpineText testID={`${id}-where`} style={styles.noticeBody}>{`${copy.cannotOpen} ${where}`}</AlpineText>
      ) : null}
      <AlpineButton
        testID={`${id}-open`}
        label={copy.openPhoneSettings}
        tone="secondary"
        arrow={false}
        onPress={() => void open().then((opened) => setCannotOpen(!opened))}
      />
    </EntryNotice>
  );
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
  const android = Platform.OS === 'android';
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
  const numbering = known?.sync.ridesWaitingForNumber ? copy.waitingForNumber : null;
  const refused = known?.sync.refusedRides ? `${copy.refusedRides}: ${known.sync.refusedRides}` : null;

  return (
    <SubScreen testID="gps-screen" title={t.appAlpine.gps} onBack={onBack}>
      {checks === 'loading' ? (
        <LoadingNotice />
      ) : checks === 'error' ? (
        <ErrorNotice title={copy.error} onRetry={() => void refresh()} />
      ) : (
        <>
          {checks.foreground && checks.background ? null : (
            <Problem
              id="gps-location"
              error
              title={copy.permissionTitle}
              body={copy.permissionBody}
              where={copy.whereLocation}
              open={openAppSettings}
            />
          )}
          {checks.precise === 'bad' ? (
            <Problem
              id="gps-precise"
              error
              title={copy.preciseTitle}
              body={copy.preciseBody}
              where={copy.whereLocation}
              open={openAppSettings}
            />
          ) : null}
          {checks.battery === 'bad' ? (
            <Problem
              id="gps-battery"
              title={copy.batteryTitle}
              body={copy.batteryBody}
              where={copy.whereBattery}
              open={openAppSettings}
            />
          ) : null}
          {checks.notifications === 'bad' ? (
            <Problem
              id="gps-notifications"
              title={copy.notificationsTitle}
              body={copy.notificationsBody}
              where={copy.whereNotifications}
              open={openNotificationSettings}
            />
          ) : null}
          <Rows>
            <Row label={copy.foreground} value={checks.foreground ? copy.allowed : copy.notAllowed} />
            {checks.foreground ? (
              <Row
                testID="gps-precise-row"
                label={copy.precise}
                value={{ ok: copy.preciseOk, bad: copy.preciseBad, unknown: copy.unknown }[checks.precise]}
              />
            ) : null}
            <Row label={copy.background} value={checks.background ? copy.allowed : copy.notAllowed} />
            {android ? (
              <Row
                testID="gps-battery-row"
                label={copy.battery}
                value={{ ok: copy.batteryOk, bad: copy.batteryBad, unknown: copy.unknown }[checks.battery]}
              />
            ) : null}
            <Row
              testID="gps-notifications-row"
              label={copy.notifications}
              value={{ ok: copy.notificationsOk, bad: copy.notAllowed, unknown: copy.unknown }[checks.notifications]}
            />
            <Row
              label={copy.recording}
              value={checks.running ? copy.working : checks.riding ? copy.notWorking : copy.noRide}
            />
            <Row testID="gps-sending" label={copy.sending} detail={[paused, waiting, numbering, refused].filter(Boolean).join('. ')} />
          </Rows>
        </>
      )}
      {android ? (
        <View testID="gps-tips" style={styles.tips}>
          <SectionTitle>{copy.tipsTitle}</SectionTitle>
          <AlpineText>{copy.tipsNote}</AlpineText>
          {{ xiaomi: [copy.xiaomiAutostart, copy.xiaomiBattery], samsung: [copy.samsungSleep], other: [] }[
            phoneBrand() ?? 'other'
          ].map((step) => (
            <AlpineText key={step}>{step}</AlpineText>
          ))}
          <AlpineText>{copy.tipLockScreen}</AlpineText>
          <AlpineText>{copy.tipsVary}</AlpineText>
        </View>
      ) : null}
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
  tips: { gap: 8, marginBottom: 16 },
});
