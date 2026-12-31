import React, { useMemo } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';
import * as Haptics from 'expo-haptics';

import { useAccountAnswer } from '../hooks/useAccountAnswer';
import { ActivityService } from '../services/api';
import { APP_BRAND_NAME } from '../theme/brand';
import { useI18n } from '../i18n/useI18n';
import { ProductCard } from '../components/product/ProductCard';
import { Metric } from '../components/product/Metric';
import { PrimaryButton } from '../components/product/PrimaryButton';
import { RideMapView } from '../components/RideMapView';
import { RouteLine } from '../components/ride/alpine/RouteLine';
import { useMapsSwitch } from '../map/mapsSwitch';
import { useRideHoldsMaps } from '../map/useRideHoldsMaps';
import { EmptyState } from '../components/ui/EmptyState';
import { SkeletonBlock } from '../components/ui/SkeletonBlock';
import { EdgeStateBanner } from '../components/ui/EdgeStateBanner';
import { getSemanticColors } from '../theme/semantic';
import { PRODUCT_TYPOGRAPHY } from '../theme/typography';
import {
  averageSpeedKmh,
  formatDurationSeconds,
  routeViewport,
} from '../utils/activityMetrics';

const stylesheet = StyleSheet.create((theme) => {
  const semantic = getSemanticColors(theme.colors);
  return {
    container: { flex: 1, backgroundColor: semantic.canvas.background },
    header: {
      minHeight: 56,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      borderBottomWidth: 1,
      borderBottomColor: semantic.border.subtle,
      backgroundColor: semantic.surface.raised,
    },
    back: {
      ...PRODUCT_TYPOGRAPHY.title,
      color: semantic.text.primary,
      width: 44,
    },
    brand: {
      ...PRODUCT_TYPOGRAPHY.bodyMedium,
      color: semantic.text.primary,
      letterSpacing: 0.6,
    },
    headerSpacer: { width: 44 },
    scroll: { flex: 1 },
    content: { padding: 16, gap: 16, paddingBottom: 96 },
    title: {
      ...PRODUCT_TYPOGRAPHY.title,
      color: semantic.text.primary,
    },
    date: {
      ...PRODUCT_TYPOGRAPHY.body,
      color: semantic.text.secondary,
      marginTop: 4,
    },
    status: {
      ...PRODUCT_TYPOGRAPHY.bodyMedium,
      marginTop: 10,
    },
    metricGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 12,
    },
    metricCell: {
      width: '47%',
      minWidth: 140,
    },
    mapWrap: {
      height: 280,
      borderRadius: 12,
      overflow: 'hidden',
      marginTop: 12,
    },
    sectionTitle: {
      ...PRODUCT_TYPOGRAPHY.bodyMedium,
      color: semantic.text.primary,
    },
    body: {
      ...PRODUCT_TYPOGRAPHY.body,
      color: semantic.text.secondary,
      marginTop: 6,
    },
    errorText: {
      ...PRODUCT_TYPOGRAPHY.body,
      color: semantic.status.error,
      marginTop: 8,
    },
    stateWrap: { padding: 16, gap: 12 },
  };
});

interface ActivityDetailScreenProps {
  onBack?: () => void;
  onShare?: () => void;
  onDownload?: () => void;
  activityId?: number;
}

function formatActivityDate(value: string | undefined, localeTag: string): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(localeTag);
}

function activityLabel(
  type: string,
  t: ReturnType<typeof useI18n.getState>['t'],
): string {
  if (type === 'BIKE') return t.training.bike;
  if (type === 'RUN') return t.training.run;
  if (type === 'WALK') return t.training.walk;
  return type;
}

export const ActivityDetailScreen: React.FC<ActivityDetailScreenProps> = ({
  activityId,
  onBack,
  onShare,
  onDownload,
}) => {
  const { theme } = useUnistyles();
  const { t, locale } = useI18n();
  const s = stylesheet;
  const semantic = getSemanticColors(theme.colors);
  const localeTag = locale === 'pl' ? 'pl-PL' : 'en-US';
  const mapsOn = useMapsSwitch((state) => state.on);
  const rideHolds = useRideHoldsMaps();
  // The screen without the padding of its content, of the card and the card's border.
  const lineWidth = useWindowDimensions().width - 66;

  const ask = useMemo(() => (activityId ? () => ActivityService.getDetail(activityId) : null), [activityId]);
  const { data: detail, kept, loading, reload } = useAccountAnswer(ask);
  // Without an answer: the summary kept on the phone, without the route.
  const data = detail ?? kept?.items.find((item) => item.id === activityId) ?? null;
  const offline = !detail && data !== null;
  const routeCoordinates = detail?.route_coords ?? [];
  const viewport = useMemo(() => routeViewport(routeCoordinates), [routeCoordinates]);
  const avgSpeed = data ? averageSpeedKmh(data.distance, data.duration) : null;
  const verificationScore = detail?.verification_score ?? data?.verification_score ?? null;
  const statusLabel = data?.is_verified
    ? t.activityDetail.verified
    : data?.rejection_reason
      ? t.activityDetail.rejected
      : t.activityDetail.pending;

  if (!activityId) {
    return (
      <SafeAreaView style={s.container} edges={['top']}>
        <EmptyState message={t.activityDetail.unavailable} icon="training" />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.container} edges={['top']}>
      <View style={s.header}>
        <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={t.training.back}>
          <Text style={s.back}>←</Text>
        </Pressable>
        <Text style={s.brand}>{APP_BRAND_NAME}</Text>
        <View style={s.headerSpacer} />
      </View>

      {offline ? (
        <EdgeStateBanner
          title={t.errors.network}
          message={t.errors.offlineCache}
          variant="offline"
        />
      ) : null}

      {loading && !data ? (
        <SkeletonBlock height={240} style={{ margin: 16 }} />
      ) : !data ? (
        <View style={s.stateWrap}>
          <EmptyState
            message={t.activityDetail.unavailable}
            hint={t.activityDetail.loadingHint}
            icon="training"
          />
          <PrimaryButton
            label={t.common.retry}
            onPress={() => void reload()}
            variant="secondary"
            testID="activity-detail-retry"
          />
        </View>
      ) : (
        <ScrollView style={s.scroll} contentContainerStyle={s.content}>
          <ProductCard variant="raised">
            <Text style={s.title}>{activityLabel(data.type, t)}</Text>
            <Text style={s.date}>{formatActivityDate(data.start_time, localeTag)}</Text>
            <Text
              style={[
                s.status,
                {
                  color: data.is_verified
                    ? semantic.status.success
                    : data?.rejection_reason
                      ? semantic.status.error
                      : semantic.status.warning,
                },
              ]}
            >
              {statusLabel}
            </Text>
            {data?.rejection_reason ? (
              <Text style={s.errorText}>{data.rejection_reason}</Text>
            ) : null}
          </ProductCard>

          <View style={s.metricGrid}>
            <View style={s.metricCell}>
              <ProductCard>
                <Metric
                  label={t.activityDetail.stats.distance}
                  value={`${(Math.max(0, data.distance) / 1000).toFixed(2)} ${t.activityDetail.stats.distanceUnit}`}
                  testID="activity-detail-distance"
                />
              </ProductCard>
            </View>
            <View style={s.metricCell}>
              <ProductCard>
                <Metric
                  label={t.activityDetail.stats.time}
                  value={formatDurationSeconds(data.duration)}
                  testID="activity-detail-duration"
                />
              </ProductCard>
            </View>
            <View style={s.metricCell}>
              <ProductCard>
                <Metric
                  label={t.activityDetail.stats.avgSpeed}
                  value={
                    avgSpeed == null
                      ? '—'
                      : `${avgSpeed.toFixed(1)} ${t.activityDetail.stats.speedUnit}`
                  }
                  testID="activity-detail-avg-speed"
                />
              </ProductCard>
            </View>
            <View style={s.metricCell}>
              <ProductCard>
                <Metric
                  label={t.activityDetail.verification}
                  value={
                    verificationScore == null
                      ? '—'
                      : `${Math.round(Math.max(0, Math.min(1, verificationScore)) * 100)}%`
                  }
                  testID="activity-detail-verification"
                />
              </ProductCard>
            </View>
          </View>

          <ProductCard>
            <Text style={s.sectionTitle}>{t.activityDetail.route}</Text>
            {routeCoordinates.length >= 2 && mapsOn && rideHolds ? (
              <View style={{ marginTop: 12 }} testID="activity-detail-route-map">
                <RouteLine route={routeCoordinates} width={lineWidth} />
                <Text style={s.body}>{t.maps.afterRide}</Text>
              </View>
            ) : routeCoordinates.length >= 2 && viewport.center ? (
              <View style={s.mapWrap} testID="activity-detail-route-map">
                <RideMapView
                  userCoordinate={viewport.center}
                  zoomLevel={viewport.zoom}
                  routeCoordinates={routeCoordinates}
                  showRiderMarker={false}
                />
              </View>
            ) : (
              <Text style={s.body}>
                {detail
                  ? t.activityDetail.noRouteData
                  : t.activityDetail.routeUnavailableOffline}
              </Text>
            )}
          </ProductCard>

          <ProductCard>
            <Text style={s.sectionTitle}>{t.activityDetail.dataIntegrity}</Text>
            <Text style={s.body}>
              {detail
                ? t.activityDetail.detailSource
                : t.activityDetail.cachedSummaryOnly}
            </Text>
          </ProductCard>

          {onShare || onDownload ? (
            <View style={{ gap: 10 }}>
              {onShare ? (
                <PrimaryButton
                  label={t.activityDetail.shareRide}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
                    onShare();
                  }}
                />
              ) : null}
              {onDownload ? (
                <PrimaryButton
                  label={t.activityDetail.downloadGpx}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
                    onDownload();
                  }}
                  variant="secondary"
                />
              ) : null}
            </View>
          ) : null}
        </ScrollView>
      )}
    </SafeAreaView>
  );
};
