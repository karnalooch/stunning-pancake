import React, { useRef } from 'react';
import { StyleSheet, View, type ScrollView } from 'react-native';
import { useI18n } from '../../i18n/useI18n';
import type { DepartmentTreeNode, PublicTenantOption } from '../../services/api';
import { ALPINE_DAY, ALPINE_RADIUS } from '../../theme/alpineIvory';
import { ALPINE_ENTRY } from '../../theme/alpineIvoryParts';
import { AlpineButton } from '../alpine/AlpineButton';
import { AlpineText } from '../alpine/AlpineText';
import { AlpineTile } from '../alpine/AlpineTile';
import {
  EntryChoices,
  EntryField,
  EntryHeading,
  EntryHero,
  EntryLink,
  EntryNotice,
  EntryProgress,
  EntryScreen,
  EntrySteps,
  useEntryLayout,
} from './parts';

type LoadState = 'loading' | 'ready' | 'empty' | 'error';

/** Everything comes from OnboardingScreen, which owns the state and the requests. */
export interface OnboardingAlpineProps {
  step: 0 | 1 | 2;
  isSubmitting: boolean;
  tenantState: LoadState;
  tenants: PublicTenantOption[];
  tenantQuery: string;
  onTenantQuery: (query: string) => void;
  selectedTenantId: string;
  onSelectTenant: (id: string) => void;
  onRetryTenants: () => void;
  citySaveFailed: boolean;
  onLogout: () => void;
  canLeaveCity: boolean;
  onCityNext: () => void;
  departmentState: LoadState;
  departments: DepartmentTreeNode[];
  selectedDepartmentId: number | null;
  onSelectDepartment: (id: number) => void;
  canLeaveTeam: boolean;
  onTeamNext: () => void;
  onTeamSkip: () => void;
  summary: { user?: string | null; city?: string; team?: string };
  onFinish: () => void;
  locationDenied: boolean;
  onContinueWithoutGps: () => void;
  onCloseLocationDenied: () => void;
}

export function OnboardingAlpine(props: OnboardingAlpineProps) {
  const { t } = useI18n();
  const scroll = useRef<ScrollView>(null);
  const names = [t.onboarding.city.step, t.onboarding.department.step, t.onboarding.finish.step];
  const number = (props.step + 1) as 1 | 2 | 3;
  return (
    // `key`: every step starts at its top.
    <EntryScreen key={props.step} scrollRef={scroll}>
      <EntrySteps
        step={number}
        name={names[props.step] ?? ''}
        counter={`${t.onboarding.stepWord} ${number} ${t.onboarding.ofWord} 3`}
        progressLabel={t.entry.progress}
      />
      {props.step === 0 ? <CityStep {...props} /> : null}
      {props.step === 1 ? <TeamStep {...props} /> : null}
      {props.step === 2 ? (
        <FinishStep {...props} onDeniedShown={() => scroll.current?.scrollToEnd({ animated: false })} />
      ) : null}
    </EntryScreen>
  );
}

function CityStep(props: OnboardingAlpineProps) {
  const { t } = useI18n();
  const copy = t.onboarding.city;
  return (
    <>
      <EntryHeading title={copy.title} body={copy.description} />
      <EntryField
        testID="onboarding-city-search"
        label={t.entry.searchCity}
        value={props.tenantQuery}
        onChangeText={props.onTenantQuery}
        autoCorrect={false}
      />
      {props.tenantState === 'loading' ? (
        <EntryNotice style={styles.state}>
          <EntryProgress text={t.common.loading} />
        </EntryNotice>
      ) : props.tenantState === 'error' ? (
        <EntryNotice error style={styles.state}>
          <AlpineText>{copy.error}</AlpineText>
          <AlpineButton
            label={t.common.retry}
            tone="secondary"
            onPress={props.onRetryTenants}
            testID="onboarding-city-retry"
            style={styles.retry}
          />
        </EntryNotice>
      ) : props.tenantState === 'empty' || props.tenants.length === 0 ? (
        <EntryNotice style={styles.state}>
          <AlpineText>{props.tenantState === 'empty' ? copy.empty : copy.noSearchResults}</AlpineText>
        </EntryNotice>
      ) : (
        <EntryChoices
          grid
          items={props.tenants.map(({ id, name }) => ({ key: id, label: name }))}
          selectedKey={props.selectedTenantId}
          onSelect={props.onSelectTenant}
        />
      )}
      {props.citySaveFailed ? (
        <EntryNotice error style={styles.state}>
          <AlpineText>{copy.saveError}</AlpineText>
          <AlpineButton
            label={t.common.logout}
            tone="secondary"
            onPress={props.onLogout}
            testID="onboarding-logout"
            style={styles.retry}
          />
        </EntryNotice>
      ) : null}
      <AlpineButton
        label={props.isSubmitting ? t.common.loading : t.entry.next}
        onPress={props.onCityNext}
        disabled={!props.canLeaveCity}
        testID="onboarding-city-next"
      />
    </>
  );
}

function TeamStep(props: OnboardingAlpineProps) {
  const { t } = useI18n();
  const copy = t.onboarding.department;
  return (
    <>
      <EntryHeading title={copy.title} body={copy.description} />
      {props.departmentState === 'ready' ? (
        <EntryChoices
          items={props.departments.map(({ id, name }) => ({ key: String(id), label: name }))}
          selectedKey={props.selectedDepartmentId == null ? null : String(props.selectedDepartmentId)}
          onSelect={(key) => props.onSelectDepartment(Number(key))}
        />
      ) : (
        <EntryNotice error={props.departmentState === 'error'} style={styles.teamState}>
          {props.departmentState === 'loading' ? (
            <EntryProgress text={t.common.loading} />
          ) : (
            <AlpineText>{props.departmentState === 'error' ? copy.error : copy.empty}</AlpineText>
          )}
        </EntryNotice>
      )}
      <View style={styles.actions}>
        <AlpineButton
          label={t.entry.next}
          onPress={props.onTeamNext}
          disabled={!props.canLeaveTeam}
          testID="onboarding-department-next"
        />
        <AlpineButton
          label={t.entry.skip}
          tone="secondary"
          onPress={props.onTeamSkip}
          testID="onboarding-department-skip"
        />
      </View>
    </>
  );
}

function FinishStep(props: OnboardingAlpineProps & { onDeniedShown: () => void }) {
  const { t } = useI18n();
  const { column, side, height } = useEntryLayout();
  const copy = t.onboarding.finish;
  const rows = [
    [copy.user, props.summary.user ?? '—'],
    [copy.city, props.summary.city ?? '—'],
    [copy.department, props.summary.team ?? copy.teamSkipped],
  ] as const;
  return (
    <>
      <View style={[styles.hero, { marginHorizontal: -side }]}>
        <EntryHero width={column} height={Math.min(column * 0.4, height * 0.21)} focusY={0.38} />
      </View>
      <EntryHeading title={copy.title} body={copy.description} />
      <AlpineTile style={styles.summary}>
        {rows.map(([label, value], index) => (
          <View
            key={label}
            accessible
            accessibilityLabel={`${label}: ${value}`}
            style={[styles.summaryRow, index < rows.length - 1 ? styles.summaryLine : null]}
          >
            <AlpineText color={ALPINE_ENTRY.summaryLabel} style={styles.summaryText}>
              {label}
            </AlpineText>
            <AlpineText variant="label" style={styles.summaryText}>
              {value}
            </AlpineText>
          </View>
        ))}
      </AlpineTile>
      <AlpineButton
        label={props.isSubmitting ? t.entry.starting : t.entry.enter}
        onPress={props.onFinish}
        disabled={props.isSubmitting}
        testID="onboarding-finish-join"
      />
      {props.locationDenied ? (
        <View
          testID="onboarding-location-denied"
          accessibilityRole="alert"
          accessibilityLiveRegion="assertive"
          onLayout={props.onDeniedShown}
          style={styles.denied}
        >
          <AlpineText variant="label">{copy.gpsPermissionTitle}</AlpineText>
          <AlpineText style={styles.deniedBody}>{copy.gpsPermissionBody}</AlpineText>
          <View style={styles.actions}>
            <AlpineButton
              label={copy.continueWithoutGps}
              tone="secondary"
              onPress={props.onContinueWithoutGps}
              disabled={props.isSubmitting}
              testID="onboarding-continue-without-gps"
            />
            <EntryLink
              label={t.common.close}
              onPress={props.onCloseLocationDenied}
              testID="onboarding-location-denied-close"
            />
          </View>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  state: { marginVertical: 16 },
  teamState: { marginTop: 4, marginBottom: 16 },
  retry: { marginTop: 9.6 },
  actions: { gap: 12 },
  hero: { marginTop: -9.6, marginBottom: 8 },
  summary: { paddingVertical: 0, paddingHorizontal: 16, marginTop: 4, marginBottom: 16 },
  summaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: 16,
    paddingVertical: 12.8,
  },
  summaryLine: { borderBottomWidth: 1, borderBottomColor: ALPINE_DAY.line },
  summaryText: { flexShrink: 1, lineHeight: 20 },
  denied: {
    marginTop: 16,
    padding: 11.2,
    borderWidth: 1,
    borderColor: ALPINE_DAY.ink,
    borderRadius: ALPINE_RADIUS.field,
    backgroundColor: ALPINE_DAY.bgTop,
  },
  deniedBody: { marginTop: 4.8, marginBottom: 12.8 },
});
