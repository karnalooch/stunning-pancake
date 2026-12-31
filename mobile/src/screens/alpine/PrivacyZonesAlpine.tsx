import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, KeyboardAvoidingView, StyleSheet, View } from 'react-native';
import { useI18n } from '../../i18n/useI18n';
import { AccountProblemNotice, accountProblem, type AccountProblem } from '../../presentation/alpine/AccountProblem';
import { AlpineButton } from '../../presentation/alpine/AlpineButton';
import { AlpineText } from '../../presentation/alpine/AlpineText';
import { ErrorNotice, LoadingNotice, Row, Rows, SectionTitle, SubScreen } from '../../presentation/alpine/AppParts';
import { ConfirmSheet } from '../../presentation/alpine/ConfirmSheet';
import { EntryChoices, EntryField, EntryNotice, EntrySubmitContext } from '../../presentation/entry/parts';
import { PrivacyService, type PrivacyZone } from '../../services/api';
import { placeNow, type PlaceProblem } from '../../services/placeNow';

/** The limit of the server (PrivacyZoneViewSet.MAX_ZONES). */
const MAX_ZONES = 10;
const NAME_MAX_LENGTH = 100;
const RADII = [200, 500, 1000];

/** Zones around the places the rider does not want on routes. Set only where the rider stands. */
export function PrivacyZonesAlpine({ isRecording, onBack }: { isRecording: boolean; onBack: () => void }) {
  const { t } = useI18n();
  const copy = t.zones;
  const [zones, setZones] = useState<PrivacyZone[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [name, setName] = useState('');
  const [nameMissing, setNameMissing] = useState(false);
  const [radius, setRadius] = useState(500);
  const [placeProblem, setPlaceProblem] = useState<PlaceProblem | null>(null);
  const [problem, setProblem] = useState<AccountProblem | null>(null);
  const [added, setAdded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<PrivacyZone | null>(null);
  const submit = useRef<View>(null);
  const open = useRef(true);

  const load = useCallback(async () => {
    try {
      const found = await PrivacyService.getZones();
      if (!open.current) return;
      setZones(found);
      setLoadFailed(false);
    } catch {
      // An old list would be wrong after a change.
      if (!open.current) return;
      setZones(null);
      setLoadFailed(true);
    }
  }, []);
  useEffect(() => {
    open.current = true;
    if (!isRecording) void load();
    return () => {
      open.current = false;
    };
  }, [isRecording, load]);

  /** One change at a time, and then the list as the server has it, also after an error. */
  const change = async (request: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    setPlaceProblem(null);
    setAdded(false);
    try {
      await request();
    } catch (err) {
      setProblem(accountProblem(err));
    }
    await load();
    setBusy(false);
  };

  const add = () => {
    const label = name.trim();
    setNameMissing(!label);
    if (!label) return;
    void change(async () => {
      const place = await placeNow();
      if (typeof place === 'string') {
        setPlaceProblem(place);
        return;
      }
      // Left while the phone was looking for the place: nothing is set unseen.
      if (!open.current) return;
      await PrivacyService.createZone({ label, radius, ...place });
      setName('');
      setAdded(true);
      AccessibilityInfo.announceForAccessibility(copy.added);
    });
  };

  if (isRecording) {
    return (
      <SubScreen testID="zones-screen" title={copy.title} onBack={onBack}>
        <EntryNotice testID="zones-during-ride">
          <AlpineText>{t.feedback.afterRide}</AlpineText>
        </EntryNotice>
      </SubScreen>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.page} behavior="padding">
      <EntrySubmitContext.Provider value={submit}>
        <SubScreen testID="zones-screen" title={copy.title} onBack={onBack}>
          <AlpineText style={styles.gap}>{copy.intro}</AlpineText>
          <AlpineText style={styles.gap}>{copy.check}</AlpineText>
          {problem ? <AccountProblemNotice problem={problem} /> : null}
          {loadFailed ? (
            <ErrorNotice testID="zones-error" title={copy.loadFailed} retryTestID="zones-retry" onRetry={() => void load()} />
          ) : !zones ? (
            <LoadingNotice />
          ) : (
            <>
              {zones.length === 0 ? <AlpineText style={styles.gap}>{copy.none}</AlpineText> : null}
              <Rows>
                {zones.map((zone) => (
                  <Row
                    key={zone.id}
                    testID={`zone-${zone.id}`}
                    label={zone.label}
                    detail={`${copy.radius}: ${Math.round(zone.radius)} m`}
                    value={copy.delete}
                    onPress={() => setDeleting(zone)}
                  />
                ))}
              </Rows>
              <SectionTitle>{copy.addTitle}</SectionTitle>
              {added ? (
                <EntryNotice testID="zone-added" live={false} style={styles.gap}>
                  <AlpineText variant="label">{copy.added}</AlpineText>
                </EntryNotice>
              ) : null}
              {zones.length >= MAX_ZONES ? (
                <AlpineText testID="zones-full">{copy.full}</AlpineText>
              ) : (
                <>
                  <AlpineText style={styles.gap}>{copy.place}</AlpineText>
                  <View style={styles.gap}>
                    <EntryField
                      testID="zone-name"
                      label={copy.name}
                      value={name}
                      onChangeText={setName}
                      maxLength={NAME_MAX_LENGTH}
                      returnKeyType="done"
                      error={nameMissing ? copy.nameMissing : null}
                    />
                  </View>
                  <AlpineText variant="label" style={styles.radius}>
                    {copy.radius}
                  </AlpineText>
                  <EntryChoices
                    items={RADII.map((metres) => ({ key: String(metres), label: `${metres} m` }))}
                    selectedKey={String(radius)}
                    onSelect={(key) => setRadius(Number(key))}
                  />
                  {placeProblem ? (
                    <EntryNotice error testID={`zone-place-${placeProblem}`} style={styles.gap}>
                      <AlpineText variant="label">{copy.placeTitle}</AlpineText>
                      <AlpineText>{copy[placeProblem]}</AlpineText>
                    </EntryNotice>
                  ) : null}
                  <View ref={submit} collapsable={false}>
                    <AlpineButton testID="zone-add" label={copy.add} busy={busy} onPress={add} />
                  </View>
                </>
              )}
            </>
          )}
          {deleting ? (
            <ConfirmSheet
              testID="zone-delete-sheet"
              title={copy.deleteTitle}
              body={`${copy.deleteBody} ${deleting.label}`}
              onClose={() => setDeleting(null)}
            >
              <AlpineButton
                testID="zone-delete-cancel"
                tone="secondary"
                arrow={false}
                label={copy.cancel}
                onPress={() => setDeleting(null)}
              />
              <AlpineButton
                testID="zone-delete-confirm"
                tone="secondary"
                arrow={false}
                label={copy.delete}
                onPress={() => {
                  setDeleting(null);
                  void change(() => PrivacyService.deleteZone(deleting.id));
                }}
              />
            </ConfirmSheet>
          ) : null}
        </SubScreen>
      </EntrySubmitContext.Provider>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  gap: { marginBottom: 12 },
  radius: { marginBottom: 4.8 },
});
