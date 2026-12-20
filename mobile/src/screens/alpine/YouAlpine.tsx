import React, { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { useGameProgress } from '../../hooks/useGameProgress';
import { useRefreshOnFocus } from '../../hooks/useRefreshOnFocus';
import { useRiderStats } from '../../hooks/useRiderStats';
import { useI18n } from '../../i18n/useI18n';
import { AlpineText } from '../../presentation/alpine/AlpineText';
import { AlpineTile } from '../../presentation/alpine/AlpineTile';
import { HistoryRow, OfflineNotice, SectionTitle, TabScreen } from '../../presentation/alpine/AppParts';
import { RiderResults } from '../../presentation/alpine/RiderResults';
import { useEntryLayout } from '../../presentation/entry/parts';
import { getActiveGpsOwner } from '../../services/gpsOwner';
import { hasRideWaitingToBeSent } from '../../services/GpsSyncManager';
import { ALPINE_DAY } from '../../theme/alpineIvory';
import { ALPINE_ENTRY, ALPINE_TODAY } from '../../theme/alpineIvoryParts';

/** Read only: a finished ride of this account that the server does not have yet. */
function rideWaits(): boolean {
  const owner = getActiveGpsOwner();
  try {
    return owner != null && hasRideWaitingToBeSent(owner);
  } catch {
    return false; // unreadable store: not known, so not said
  }
}

/**
 * Tab "Ty" (ZAKLADKI-01, fourth APK): only what works with the home server. Left out:
 * rewards, garage, body data and the count of verified rides, which that server does not do.
 */
export function YouAlpine({
  user,
  onOpenSettings,
  onOpenHistory,
}: {
  /** The signed-in account; without coverage it may carry only the name. */
  user: { username?: string; email?: string; tenant_name?: string | null } | null;
  onOpenSettings: () => void;
  onOpenHistory: () => void;
}) {
  const { t } = useI18n();
  const copy = t.tabsAlpine;
  const { narrow } = useEntryLayout();
  const stats = useRiderStats();
  const { progression, level, xpBar, refresh: refreshProgress } = useGameProgress();
  const refreshStats = stats.refresh;
  useRefreshOnFocus(
    useCallback(() => {
      refreshProgress();
      void refreshStats();
    }, [refreshProgress, refreshStats]),
  );

  const name = user?.username?.trim();
  const account = [user?.email, user?.tenant_name].map((line) => line?.trim()).filter(Boolean) as string[];
  const progress = `${xpBar.current} / ${xpBar.max} XP`;
  return (
    <TabScreen testID="you-screen" title={t.tabs.you} onOpenSettings={onOpenSettings}>
      {stats.offline ? (
        <OfflineNotice testID="you-offline" noConnection={stats.noConnection} notCounted={rideWaits()} />
      ) : null}
      {name ? (
        <View accessible accessibilityLabel={[name, ...account].join(', ')} testID="you-account">
          <AlpineTile style={[styles.account, narrow ? null : styles.accountRow]}>
            <View style={styles.initial}>
              <AlpineText variant="label" maxFontSizeMultiplier={1.3} style={styles.heading}>
                {name[0]!.toUpperCase()}
              </AlpineText>
            </View>
            <View style={styles.accountText}>
              <AlpineText variant="label" style={styles.heading}>
                {name}
              </AlpineText>
              {account.map((line) => (
                <AlpineText key={line} variant="caption" color={ALPINE_ENTRY.summaryLabel}>
                  {line}
                </AlpineText>
              ))}
            </View>
          </AlpineTile>
        </View>
      ) : null}

      <RiderResults stats={stats} />
      <HistoryRow onPress={onOpenHistory} testID="you-history" />

      <SectionTitle>{copy.progress}</SectionTitle>
      <View
        accessible
        testID="you-progress"
        accessibilityLabel={`${copy.level} ${level}, ${progress}. ${copy.daysInRow}: ${progression.streakDays}. ${copy.onlyThisPhone}`}
      >
        <AlpineTile style={styles.progress}>
          <View style={styles.line}>
            <AlpineText variant="label">{`${copy.level} ${level}`}</AlpineText>
            <AlpineText variant="caption" color={ALPINE_ENTRY.summaryLabel}>
              {progress}
            </AlpineText>
          </View>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${xpBar.pct}%` }]} />
          </View>
          <View style={styles.line}>
            <AlpineText variant="caption" color={ALPINE_ENTRY.summaryLabel} style={styles.shrink}>
              {copy.daysInRow}
            </AlpineText>
            <AlpineText variant="label">{progression.streakDays}</AlpineText>
          </View>
          <AlpineText variant="caption" color={ALPINE_ENTRY.summaryLabel}>
            {copy.onlyThisPhone}
          </AlpineText>
        </AlpineTile>
      </View>
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  account: { gap: 16, paddingHorizontal: 16, paddingVertical: 16, marginBottom: 12 },
  accountRow: { flexDirection: 'row', alignItems: 'center' },
  accountText: { flexShrink: 1, gap: 2 },
  initial: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 2,
    borderColor: ALPINE_DAY.label,
    backgroundColor: ALPINE_DAY.bgTop,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: ALPINE_TODAY.heading,
  progress: { paddingHorizontal: 16, paddingVertical: 12.8, gap: 4, marginBottom: 12 },
  line: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 12,
  },
  track: { height: 8, borderRadius: 4, backgroundColor: ALPINE_DAY.line, marginVertical: 6, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4, backgroundColor: ALPINE_DAY.label },
  shrink: { flexShrink: 1 },
});
