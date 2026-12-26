import React, { useCallback } from 'react';
import { StyleSheet } from 'react-native';
import { useRefreshOnFocus } from '../../hooks/useRefreshOnFocus';
import { useRiderStats } from '../../hooks/useRiderStats';
import { useI18n } from '../../i18n/useI18n';
import { AlpineButton } from '../../presentation/alpine/AlpineButton';
import { AlpineText } from '../../presentation/alpine/AlpineText';
import { AlpineTile } from '../../presentation/alpine/AlpineTile';
import { SectionTitle, TabScreen } from '../../presentation/alpine/AppParts';
import { RiderResults } from '../../presentation/alpine/RiderResults';
import { ALPINE_TODAY } from '../../theme/alpineIvoryParts';
import { ClubEvent } from './ClubEvent';
import { SavedResultsNotice } from './SavedResultsNotice';

/**
 * Tab "Klub": one event (KLUB-01), then the rider's city and own results (ZAKLADKI-01). Left
 * out, without a word about it: the ranking and duels of cities, which the home server does
 * not have (#926).
 */
export function ClubAlpine({
  city,
  sendingOverdue = false,
  onOpenSettings,
  onOpenStartRide,
}: {
  /** From the account; without coverage it may be missing, then the section is too. */
  city?: string | null;
  /** From the ride screens: does anything wait longer than usual to be sent. */
  sendingOverdue?: boolean;
  onOpenSettings: () => void;
  /** Absent while a ride is recorded. */
  onOpenStartRide?: () => void;
}) {
  const { t } = useI18n();
  const copy = t.tabsAlpine;
  const stats = useRiderStats();
  const { refresh } = stats;
  useRefreshOnFocus(useCallback(() => void refresh(), [refresh]));
  const name = city?.trim();
  return (
    <TabScreen testID="club-screen" title={t.tabs.club} onOpenSettings={onOpenSettings}>
      <SavedResultsNotice stats={stats} sendingOverdue={sendingOverdue} testID="club-offline" />
      <ClubEvent />
      {name ? (
        <>
          <SectionTitle>{copy.city}</SectionTitle>
          <AlpineTile testID="club-city" style={styles.city}>
            <AlpineText variant="label" style={ALPINE_TODAY.heading}>
              {name}
            </AlpineText>
          </AlpineTile>
        </>
      ) : null}
      <RiderResults stats={stats}>
        {onOpenStartRide ? (
          <AlpineButton
            testID="club-start-ride"
            tone="start"
            leadingIcon="ui-play"
            label={t.appAlpine.startRide}
            onPress={onOpenStartRide}
          />
        ) : null}
      </RiderResults>
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  city: { paddingHorizontal: 16, paddingVertical: 12.8, marginBottom: 12 },
});
