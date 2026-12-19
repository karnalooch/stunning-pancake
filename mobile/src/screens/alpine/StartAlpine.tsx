import React, { useEffect, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { DevEnvironmentBanner } from '../../components/DevEnvironmentBanner';
import { useRideRisk } from '../../hooks/useRideRisk';
import { useI18n } from '../../i18n/useI18n';
import { AlpineButton } from '../../presentation/alpine/AlpineButton';
import { AlpineText } from '../../presentation/alpine/AlpineText';
import { AlpineScreen } from '../../presentation/alpine/AlpineScreen';
import { NewMessage, UnsentNotice } from '../../presentation/alpine/AppParts';
import { ALPINE_LOGO, getAlpineIcon } from '../../presentation/alpine/icons';
import { alpineColumnWidth } from '../../presentation/alpine/styleHelpers';
import type { ActivitySportType } from '../../services/api';
import type { RideEdgeMessage } from '../../services/apiRetry';
import { ALPINE_DAY, ALPINE_FONT_FAMILY, ALPINE_RADIUS } from '../../theme/alpineIvory';
import { ALPINE_NOTICE, ALPINE_TITLE_MAX_SCALE } from '../../theme/alpineIvoryParts';
import { APP_BRAND_NAME } from '../../theme/brand';
import { useAlpineFonts } from '../../theme/useAlpineFonts';
import { ACTIVITY_SPORT_OPTIONS } from '../../types/activitySport';

/**
 * ALPINE IVORY Start (ride preparation), issue 424 PR-08.
 *
 * Same props and behaviour as `StartRideScreen`; only the presentation differs.
 * Kept: the double-start guard (`isStarting` plus a synchronous ref so two
 * taps in one frame cannot both start), GPS recovery banner, GPS wizard link,
 * go-live button while recording, start error and ride-edge messages and every
 * testID. No "Indoor" (decision P4 = A). The measurement note is static text:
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
}> = ({ title, message, detail, onDismiss, closeLabel, alert, tone = 'neutral', testID }) => (
  <View
    testID={testID}
    accessibilityRole={alert ? 'alert' : undefined}
    style={[styles.notice, tone === 'error' ? styles.noticeError : null]}
  >
    {title ? <AlpineText variant="label">{title}</AlpineText> : null}
    <AlpineText>{message}</AlpineText>
    {detail ? <AlpineText variant="caption">{detail}</AlpineText> : null}
    {onDismiss ? (
      <Pressable accessibilityRole="button" accessibilityLabel={closeLabel} onPress={onDismiss} style={styles.dismiss}>
        <Text allowFontScaling style={styles.dismissText}>
          {closeLabel}
        </Text>
      </Pressable>
    ) : null}
  </View>
);

export const StartAlpine: React.FC<StartAlpineProps> = ({
  isRecording,
  onStartRide,
  onGoToRide,
  onOpenGpsWizard,
  onBackToToday,
  gpsRecoveryVisible = false,
  gpsRecoveryBusy = false,
  onGpsRecoveryPress,
  startRideError,
  onDismissStartRideError,
  rideEdgeMessage,
  onDismissRideEdgeMessage,
}) => {
  useAlpineFonts();
  const { t, locale } = useI18n();
  const { width } = useWindowDimensions();
  const column = alpineColumnWidth(width);
  const logoWidth = column * 0.59 * 0.9;
  const [selectedSport, setSelectedSport] = useState<ActivitySportType>('BIKE');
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
      await onStartRide(selectedSport);
    } finally {
      startingRef.current = false;
      if (mountedRef.current) setIsStarting(false);
    }
  };

  const text = t.startAlpine;
  const risk = useRideRisk();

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

      <NewMessage message={rideEdgeMessage}>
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
        />
      ) : null}

      <UnsentNotice visible={gpsRecoveryVisible} busy={gpsRecoveryBusy} onPress={onGpsRecoveryPress} />

      {isRecording ? null : (
        <>
          <AlpineText variant="label" style={styles.kindLabel}>
            {text.kindLabel}
          </AlpineText>
          <View accessibilityRole="radiogroup" accessibilityLabel={text.kindLabel} style={styles.kinds}>
            {ACTIVITY_SPORT_OPTIONS.map((option) => {
              const selected = selectedSport === option.type;
              const label = locale === 'pl' ? option.labelPl : option.labelEn;
              return (
                <Pressable
                  key={option.type}
                  testID={`start-ride-sport-${option.type.toLowerCase()}`}
                  accessibilityRole="radio"
                  accessibilityLabel={label}
                  accessibilityState={{ checked: selected }}
                  onPress={() => setSelectedSport(option.type)}
                  style={[styles.kind, selected ? styles.kindSelected : null]}
                >
                  <Text allowFontScaling style={[styles.kindText, selected ? styles.kindTextSelected : null]}>
                    {label}
                  </Text>
                  {selected ? (
                    <Image
                      accessible={false}
                      importantForAccessibility="no"
                      source={getAlpineIcon('day', 'ui-check')}
                      style={styles.check}
                    />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
          {risk ? (
            <Notice
              testID="start-ride-risk"
              title={text.riskTitle}
              message={risk === 'location' ? text.riskLocation : text.riskBattery}
              closeLabel={t.common.close}
            />
          ) : null}
          <Notice message={text.gpsNote} closeLabel={t.common.close} />
        </>
      )}

      <View style={styles.actions}>
        {isRecording ? (
          <AlpineButton label={text.goToRide} onPress={onGoToRide} testID="start-ride-go-live" />
        ) : (
          <AlpineButton
            label={isStarting ? text.starting : text.start}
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
  kindLabel: { marginTop: 10.4, marginBottom: 4 },
  kinds: { gap: 8, marginBottom: 8 },
  kind: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: ALPINE_DAY.fieldBorder,
    borderRadius: ALPINE_RADIUS.field,
    backgroundColor: ALPINE_DAY.field,
    paddingVertical: 7.2,
    paddingHorizontal: 10.4,
  },
  kindSelected: { borderWidth: 2, borderColor: ALPINE_DAY.check },
  kindText: { fontFamily: ALPINE_FONT_FAMILY.regular, fontSize: 16, color: ALPINE_DAY.ink },
  kindTextSelected: { fontFamily: ALPINE_FONT_FAMILY.bold },
  check: { width: 24, height: 24 },
  notice: {
    marginTop: 11.2,
    marginBottom: 12,
    padding: ALPINE_NOTICE.padding,
    borderLeftWidth: ALPINE_NOTICE.borderLeftWidth,
    borderLeftColor: ALPINE_DAY.label,
    backgroundColor: ALPINE_DAY.bgTop,
    gap: 4,
  },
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
