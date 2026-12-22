import React, { useEffect, useRef } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import {
  getVisionActivityHistoryFixture,
  getVisionHomePreviewState,
  isVisionFixtures,
} from '../../bootstrap/visionFixtures';
import { DevEnvironmentBanner } from '../../components/DevEnvironmentBanner';
import { usePlatformNotices } from '../../hooks/usePlatformNotices';
import { useRefreshOnFocus } from '../../hooks/useRefreshOnFocus';
import { useRiderStats } from '../../hooks/useRiderStats';
import { useI18n } from '../../i18n/useI18n';
import { AlpineButton } from '../../presentation/alpine/AlpineButton';
import { AlpineScreen } from '../../presentation/alpine/AlpineScreen';
import { AlpineText } from '../../presentation/alpine/AlpineText';
import { SettingsButton } from '../../presentation/alpine/SettingsButton';
import { AlpineTile } from '../../presentation/alpine/AlpineTile';
import {
  EdgeNotice,
  ErrorNotice,
  LoadingNotice,
  OfflineNotice,
  SectionTitle,
  UnsentNotice,
} from '../../presentation/alpine/AppParts';
import { ALPINE_HERO } from '../../presentation/alpine/icons';
import { alpineGradient } from '../../presentation/alpine/styleHelpers';
import { EntryLink, EntryLogo, EntryNotice, useEntryLayout } from '../../presentation/entry/parts';
import type { ActivityItem } from '../../services/api';
import type { RideEdgeMessage } from '../../services/apiRetry';
import { ALPINE_RULE, ALPINE_SCREEN_PADDING, ALPINE_TODAY } from '../../theme/alpineIvoryParts';
import { activityTypeLabel, formatActivityDate, formatDecimal, formatKm, formatRideTime } from '../../utils/activityFormat';

interface TodayAlpineProps {
  tenantId: string | null;
  /** False: the app was opened without coverage and the server has not answered yet. */
  accountConfirmed?: boolean;
  isRecording: boolean;
  /** km/h */
  liveSpeed: number;
  /** km */
  liveDistance: number;
  onOpenStartRide: () => void;
  onGoToRide: () => void;
  onOpenSettings: () => void;
  onOpenHistory: () => void;
  rideEdgeMessage?: RideEdgeMessage | null;
  onDismissRideEdgeMessage?: () => void;
  gpsRecoveryVisible?: boolean;
  gpsRecoveryBusy?: boolean;
  onGpsRecoveryPress?: () => void;
}

/** Last ride: the rider's history, or the fixed one of the visual-proof build. */
function useLastRide() {
  const stats = useRiderStats();
  const preview = getVisionHomePreviewState(isVisionFixtures());
  if (!preview) return stats;
  const fixture = getVisionActivityHistoryFixture(true)?.[0] as ActivityItem | undefined;
  return {
    latest: preview === 'empty' || preview === 'loading' ? null : (fixture ?? null),
    loading: preview === 'loading',
    offline: preview === 'offline',
    noConnection: preview === 'offline',
    error: preview === 'error',
    refresh: stats.refresh,
  };
}

/**
 * ALPINE IVORY Today (prototype e5-10 `activity-flow/today.js`).
 * Same data as `RideDashboardScreen`. Left out on purpose: the four pillars (no such
 * screens) and the weekly chart (not in the design), decision P3 = A of the #424 plan.
 * While a ride is recorded this is a way back to it.
 */
export function TodayAlpine({ accountConfirmed = true, ...props }: TodayAlpineProps) {
  const { t, locale } = useI18n();
  const copy = t.appAlpine;
  const { column, narrow } = useEntryLayout();
  const { notice, dismiss } = usePlatformNotices(props.tenantId);
  const { latest, loading, offline, noConnection, error, refresh } = useLastRide();
  const side = { paddingHorizontal: column * ALPINE_SCREEN_PADDING };

  useRefreshOnFocus(refresh);
  // Opened without coverage: what could not be loaded then is loaded once the server answers.
  const wasConfirmed = useRef(accountConfirmed);
  useEffect(() => {
    if (accountConfirmed && !wasConfirmed.current) void refresh();
    wasConfirmed.current = accountConfirmed;
  }, [accountConfirmed, refresh]);

  return (
    <AlpineScreen testID="today-screen" contentStyle={styles.page}>
      <View style={[styles.header, side]}>
        <EntryLogo width={column * 0.42} />
        <SettingsButton onPress={props.onOpenSettings} testID="home-settings" />
      </View>

      {props.isRecording ? (
        <View style={[styles.live, side]}>
          <AlpineText variant="title">{t.dashboard.currentRide}</AlpineText>
          <View style={styles.rule} />
          <View style={styles.metrics}>
            <Metric label={copy.speed} value={`${formatDecimal(props.liveSpeed, locale)} km/h`} testID="home-live-speed" />
            <Metric
              label={t.activityDetail.stats.distance}
              value={`${formatDecimal(props.liveDistance, locale)} km`}
              testID="home-live-distance"
            />
          </View>
        </View>
      ) : (
        <View style={narrow ? null : styles.hero}>
          {narrow ? null : (
            // Enlarged text needs the whole width, so there the decoration gives way.
            <View style={StyleSheet.absoluteFill} importantForAccessibility="no-hide-descendants">
              <Image source={ALPINE_HERO} resizeMode="cover" style={styles.heroImage} />
              <View style={[StyleSheet.absoluteFill, alpineGradient(ALPINE_TODAY.heroShade, '90deg')]} />
              <View style={[styles.heroFade, alpineGradient(ALPINE_TODAY.heroFade)]} />
            </View>
          )}
          <View style={[styles.heroText, side]}>
            <AlpineText variant="title" style={narrow ? null : { maxWidth: column * 0.44 }}>
              {copy.todayTitle}
            </AlpineText>
            <View style={styles.rule} />
            <AlpineText style={[styles.heroBody, narrow ? null : styles.heroBodyWidth]}>{copy.todayBody}</AlpineText>
          </View>
        </View>
      )}

      <View style={side}>
        {props.isRecording ? (
          <AlpineButton
            label={t.startAlpine.goToRide}
            arrow={narrow ? false : undefined}
            onPress={props.onGoToRide}
            testID="home-go-to-ride"
          />
        ) : (
          <AlpineButton
            label={copy.startRide}
            tone="start"
            leadingIcon="ui-play"
            onPress={props.onOpenStartRide}
            testID="home-open-start-ride"
            style={narrow ? null : styles.overHero}
          />
        )}

        <View style={styles.notices}>
          <DevEnvironmentBanner />
          <EdgeNotice
            testID="home-edge-message"
            message={props.rideEdgeMessage}
            onDismiss={props.onDismissRideEdgeMessage}
          />
          <UnsentNotice
            visible={props.gpsRecoveryVisible}
            busy={props.gpsRecoveryBusy}
            onPress={props.onGpsRecoveryPress}
          />
          {notice ? (
            <EntryNotice testID="home-platform-notice" error={notice.severity === 'critical'} style={styles.notice}>
              <AlpineText variant="label">{locale === 'pl' ? notice.title_pl : notice.title_en}</AlpineText>
              <AlpineText>{locale === 'pl' ? notice.body_pl : notice.body_en}</AlpineText>
              {notice.dismissible ? (
                <EntryLink
                  bold
                  label={t.common.close}
                  accessibilityLabel={`${t.common.close}: ${locale === 'pl' ? notice.title_pl : notice.title_en}`}
                  onPress={() => dismiss(notice.id)}
                  style={styles.dismiss}
                />
              ) : null}
            </EntryNotice>
          ) : null}
        </View>

        <SectionTitle>{copy.activity}</SectionTitle>
        {error && !loading ? (
          <ErrorNotice
            testID="home-stats-error"
            retryTestID="home-stats-retry"
            title={t.dashboard.historyErrorTitle}
            body={t.dashboard.historyErrorBody}
            onRetry={() => void refresh()}
          />
        ) : (
          <>
            {offline ? <OfflineNotice testID="home-stats-offline" noConnection={noConnection} /> : null}
            {latest ? (
              <AlpineTile
                testID="home-last-ride"
                onPress={props.onOpenHistory}
                accessibilityLabel={[
                  t.dashboard.lastRide,
                  activityTypeLabel(latest.type, t),
                  formatKm(latest.distance, locale),
                  formatRideTime(latest, t),
                  formatActivityDate(latest.start_time, locale),
                ].join(', ')}
                style={styles.tile}
              >
                <AlpineText variant="label" style={styles.centered}>
                  {activityTypeLabel(latest.type, t)}
                </AlpineText>
                <AlpineText style={styles.centered}>
                  {`${formatKm(latest.distance, locale)} · ${formatRideTime(latest, t)}`}
                </AlpineText>
                <AlpineText variant="caption" style={styles.centered}>
                  {formatActivityDate(latest.start_time, locale)}
                </AlpineText>
              </AlpineTile>
            ) : loading ? (
              <LoadingNotice />
            ) : (
              <AlpineTile testID="home-first-use-empty" style={styles.tile}>
                <AlpineText variant="label" style={styles.centered}>
                  {copy.noRides}
                </AlpineText>
                <AlpineText variant="caption" style={styles.centered}>
                  {copy.noRidesBody}
                </AlpineText>
              </AlpineTile>
            )}
          </>
        )}
      </View>
    </AlpineScreen>
  );
}

function Metric({ label, value, testID }: { label: string; value: string; testID: string }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} testID={testID} style={styles.metric}>
      <AlpineText variant="caption">{label}</AlpineText>
      <AlpineText variant="label" style={styles.metricValue}>
        {value}
      </AlpineText>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 0, paddingTop: 0 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 12,
  },
  hero: { minHeight: ALPINE_TODAY.heroHeight, overflow: 'hidden' },
  heroImage: { width: '100%', height: '100%' },
  heroFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 24 },
  heroText: { paddingVertical: 20 },
  heroBody: { marginTop: 13.6 },
  heroBodyWidth: { maxWidth: 160 },
  rule: {
    width: ALPINE_RULE.width,
    height: ALPINE_RULE.height,
    borderRadius: ALPINE_RULE.radius,
    backgroundColor: ALPINE_RULE.color,
    marginTop: 14.4,
  },
  overHero: { marginTop: -16 },
  live: { paddingTop: 12, paddingBottom: 16 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 32, rowGap: 8, marginTop: 14.4 },
  metric: { flexShrink: 1 },
  metricValue: { fontSize: 28, lineHeight: 34 },
  notices: { marginTop: 16 },
  notice: { marginBottom: 12 },
  dismiss: { alignSelf: 'flex-start', alignItems: 'flex-start', paddingHorizontal: 0 },
  tile: { justifyContent: 'center', gap: 4 },
  centered: { textAlign: 'center' },
});
