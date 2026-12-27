import React, { useEffect, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { DevEnvironmentBanner } from '../../components/DevEnvironmentBanner';
import { useRideRisk } from '../../hooks/useRideRisk';
import { ROUTE_GUIDE_ENABLED } from '../../ride/routeGuideSwitch';
import { useI18n } from '../../i18n/useI18n';
import { AlpineButton } from '../../presentation/alpine/AlpineButton';
import { AlpineText } from '../../presentation/alpine/AlpineText';
import { AlpineScreen } from '../../presentation/alpine/AlpineScreen';
import { NewMessage, PhoneSettingsButton, UnsentNotice } from '../../presentation/alpine/AppParts';
import { ALPINE_LOGO } from '../../presentation/alpine/icons';
import { alpineColumnWidth } from '../../presentation/alpine/styleHelpers';
import type { ActivitySportType } from '../../services/api';
import { openLocationSettings } from '../../services/phoneRideChecks';
import type { RideEdgeMessage } from '../../services/apiRetry';
import { ALPINE_DAY, ALPINE_FONT_FAMILY } from '../../theme/alpineIvory';
import { ALPINE_NOTICE, ALPINE_TITLE_MAX_SCALE } from '../../theme/alpineIvoryParts';
import { APP_BRAND_NAME } from '../../theme/brand';
import { useAlpineFonts } from '../../theme/useAlpineFonts';

/**
 * ALPINE IVORY Start (ride preparation), issue 424 PR-08.
 *
 * Same props and behaviour as `StartRideScreen`; only the presentation differs.
 * Kept: the double-start guard (`isStarting` plus a synchronous ref so two
 * taps in one frame cannot both start), GPS recovery banner, GPS wizard link,
 * go-live button while recording, start error and ride-edge messages and every
 * testID. Every ride is a bike ride: the choice of another sport is hidden (issue 498). The measurement note is static text:
 * location permission is only requested at start, and there is no heart-rate
 * sensor (plan section 2).
 */
type StartAlpineProps = {
  isRecording: boolean;
  onStartRide: (sport: ActivitySportType) => Promise<void> | void;
  onGoToRide: () => void;
  onOpenGpsWizard: () => void;
  /** Navigates back to Today (prototype: "Wróć do Dzisiaj"). */
  onBackToToday?: () => void;
  gpsRecoveryVisible?: boolean;
  /** The ride of that notice has been sent meanwhile: its place stays empty, so the buttons do not move. */
  gpsRecoverySent?: boolean;
  gpsRecoveryBusy?: boolean;
  onGpsRecoveryPress?: () => void;
  startRideError?: string | null;
  onDismissStartRideError?: () => void;
  rideEdgeMessage?: RideEdgeMessage | null;
  onDismissRideEdgeMessage?: () => void;
};

const Notice: React.FC<{
  title?: string;
  message: string;
  detail?: string;
  onDismiss?: () => void;
  closeLabel: string;
  alert?: boolean;
  tone?: 'error' | 'neutral';
  testID?: string;
  children?: React.ReactNode;
}> = ({ title, message, detail, onDismiss, closeLabel, alert, tone = 'neutral', testID, children }) => (
  <View
    testID={testID}
    accessibilityRole={alert ? 'alert' : undefined}
    style={[styles.notice, tone === 'error' ? styles.noticeError : null]}
  >
    {title ? <AlpineText variant="label">{title}</AlpineText> : null}
    <AlpineText>{message}</AlpineText>
    {detail ? <AlpineText variant="caption">{detail}</AlpineText> : null}
    {children}
    {onDismiss ? (
      <Pressable accessibilityRole="button" accessibilityLabel={closeLabel} onPress={onDismiss} style={styles.dismiss}>
        <Text allowFontScaling style={styles.dismissText}>
          {closeLabel}
        </Text>
      </Pressable>
    ) : null}
  </View>
);

/** Loaded only with the feature on: it reaches into the files of the phone. */
function RouteFile() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { RouteFileCard } = require('./RouteFileCard') as typeof import('./RouteFileCard');
  return <RouteFileCard />;
}

export const StartAlpine: React.FC<StartAlpineProps> = ({
  isRecording,
  onStartRide,
  onGoToRide,
  onOpenGpsWizard,
  onBackToToday,
  gpsRecoveryVisible = false,
  gpsRecoverySent = false,
  gpsRecoveryBusy = false,
  onGpsRecoveryPress,
  startRideError,
  onDismissStartRideError,
  rideEdgeMessage,
  onDismissRideEdgeMessage,
}) => {
  useAlpineFonts();
  const { t } = useI18n();
  const { width } = useWindowDimensions();
  const column = alpineColumnWidth(width);
  const logoWidth = column * 0.59 * 0.9;
  const [isStarting, setIsStarting] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const startingRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(
    () => () => {
      mountedRef.current = false;
    },
    [],
  );

  const handleStartRide = async () => {
    if (startingRef.current) return;
    startingRef.current = true;
    setIsStarting(true);
    try {
      await onStartRide('BIKE');
    } finally {
      startingRef.current = false;
      if (mountedRef.current) setIsStarting(false);
    }
  };

  const text = t.startAlpine;
  const risk = useRideRisk();
  // "Send now" worked: its answer takes the place of the notice with that button, no less and no more.
  const answered = gpsRecoverySent && rideEdgeMessage?.variant === 'success';
  const [noticesHeight, setNoticesHeight] = useState(0);

  return (
    <AlpineScreen testID="start-ride-screen">
      <View style={styles.header}>
        {logoFailed ? (
          <AlpineText variant="label">{APP_BRAND_NAME}</AlpineText>
        ) : (
          <Image
            accessibilityLabel={APP_BRAND_NAME}
            source={ALPINE_LOGO}
            resizeMode="contain"
            onError={() => setLogoFailed(true)}
            // Both sizes given: with `aspectRatio` alone Android takes the height of the file.
            style={{ width: logoWidth, height: (logoWidth * 120) / 524 }}
          />
        )}
      </View>

      <AlpineText variant="title" maxFontSizeMultiplier={ALPINE_TITLE_MAX_SCALE} style={styles.title}>
        {text.title}
      </AlpineText>
      {isRecording ? <AlpineText style={styles.lead}>{text.inProgress}</AlpineText> : null}

      <DevEnvironmentBanner />

      <View
        testID="start-ride-notices"
        style={answered ? { minHeight: noticesHeight } : null}
        onLayout={answered ? undefined : (e) => setNoticesHeight(e.nativeEvent.layout.height)}
      >
        <NewMessage message={rideEdgeMessage} still={answered}>
          {rideEdgeMessage ? (
            <Notice
              testID="start-ride-edge-message"
              alert={rideEdgeMessage.variant !== 'success'}
              tone={rideEdgeMessage.variant === 'error' ? 'error' : 'neutral'}
              title={rideEdgeMessage.title}
              message={rideEdgeMessage.message}
              onDismiss={onDismissRideEdgeMessage}
              closeLabel={t.common.close}
            />
          ) : null}
        </NewMessage>

        {startRideError ? (
          <Notice
            alert
            tone="error"
            testID="start-ride-error"
            message={t.errors.startRide}
            detail={startRideError}
            onDismiss={onDismissStartRideError}
            closeLabel={t.common.close}
          >
            {startRideError === t.rideMessages.locationServicesOff ? (
              <PhoneSettingsButton
                id="start-ride-location"
                where={t.gpsAlpine.whereServices}
                open={openLocationSettings}
              />
            ) : null}
          </Notice>
        ) : null}

        {answered ? null : (
          <View
            style={gpsRecoverySent ? styles.emptyPlace : null}
            pointerEvents={gpsRecoverySent ? 'none' : 'auto'}
            accessibilityElementsHidden={gpsRecoverySent}
            importantForAccessibility={gpsRecoverySent ? 'no-hide-descendants' : 'auto'}
          >
            <UnsentNotice visible={gpsRecoveryVisible} busy={gpsRecoveryBusy} onPress={onGpsRecoveryPress} />
          </View>
        )}
      </View>

      {isRecording ? null : (
        <>
          {risk ? (
            <Notice
              testID="start-ride-risk"
              title={risk === 'approximate' ? text.riskApproximateTitle : text.riskTitle}
              message={
                { location: text.riskLocation, approximate: text.riskApproximate, battery: text.riskBattery }[risk]
              }
              closeLabel={t.common.close}
            />
          ) : null}
          <Notice message={text.gpsNote} closeLabel={t.common.close} />
          {ROUTE_GUIDE_ENABLED ? <RouteFile /> : null}
        </>
      )}

      <View style={styles.actions}>
        {isRecording ? (
          <AlpineButton label={text.goToRide} onPress={onGoToRide} testID="start-ride-go-live" />
        ) : (
          <AlpineButton
            label={isStarting ? text.starting : text.start}
            tone="start"
            leadingIcon="ui-play"
            busy={isStarting}
            onPress={() => void handleStartRide()}
            testID="start-ride-primary"
          />
        )}
        <AlpineButton
          label={text.gpsWizard}
          tone="secondary"
          onPress={onOpenGpsWizard}
          testID="start-ride-gps-diagnostics"
        />
        {onBackToToday ? (
          <AlpineButton
            label={text.backToToday}
            tone="secondary"
            arrow="left"
            onPress={onBackToToday}
            testID="start-ride-back-today"
          />
        ) : null}
      </View>
    </AlpineScreen>
  );
};

const styles = StyleSheet.create({
  header: { paddingTop: 18, paddingBottom: 12 },
  title: { marginBottom: 11.2 },
  lead: { marginBottom: 16 },
  notice: {
    marginTop: 11.2,
    marginBottom: 12,
    padding: ALPINE_NOTICE.padding,
    borderLeftWidth: ALPINE_NOTICE.borderLeftWidth,
    borderLeftColor: ALPINE_DAY.label,
    backgroundColor: ALPINE_DAY.bgTop,
    gap: 4,
  },
  emptyPlace: { opacity: 0 },
  noticeError: { borderLeftColor: ALPINE_DAY.error },
  dismiss: { minHeight: 48, justifyContent: 'center' },
  dismissText: {
    fontFamily: ALPINE_FONT_FAMILY.bold,
    fontSize: 15.04,
    color: ALPINE_DAY.ink,
    textDecorationLine: 'underline',
  },
  actions: { marginTop: 12, gap: 12 },
});
