import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { useI18n } from '../../i18n/useI18n';
import { AlpineButton } from '../../presentation/alpine/AlpineButton';
import { AlpineText } from '../../presentation/alpine/AlpineText';
import { EntryNotice, EntryProgress } from '../../presentation/entry/parts';
import { RiderPreferencesService } from '../../services/RiderPreferencesService';
import { shareRideGpx, type GpxFailure } from '../../services/gpxExport';

type Step = 'idle' | 'warning' | 'working' | GpxFailure;

/** "Eksportuj GPX" of one saved ride (issue 517). Before the first file it says what it shows. */
export function GpxExport({ ride }: { ride: { id: number; start_time: string } }) {
  const { t } = useI18n();
  const copy = t.gpxAlpine;
  const [step, setStep] = useState<Step>('idle');
  const shown = useRef(true);
  useEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
    };
  }, []);

  const share = async () => {
    setStep('working');
    const result = await shareRideGpx(ride, () => shown.current);
    if (!shown.current) return;
    if (result === 'shared' || result === 'cancelled') {
      setStep('idle');
      return;
    }
    setStep(result);
    AccessibilityInfo.announceForAccessibility(copy.failures[result]);
  };

  const start = () => {
    if (RiderPreferencesService.isGpxWarningSeen()) void share();
    else setStep('warning');
  };

  if (step === 'working') {
    return (
      <EntryNotice testID="gpx-export-working" style={styles.box}>
        <EntryProgress text={copy.working} />
      </EntryNotice>
    );
  }
  if (step === 'warning') {
    return (
      <EntryNotice testID="gpx-export-warning" style={styles.box}>
        <AlpineText variant="label">{copy.warningTitle}</AlpineText>
        <AlpineText style={styles.text}>{copy.warning}</AlpineText>
        <View style={styles.buttons}>
          <AlpineButton
            label={copy.confirm}
            arrow={false}
            onPress={() => {
              RiderPreferencesService.setGpxWarningSeen();
              void share();
            }}
            testID="gpx-export-confirm"
          />
          <AlpineButton
            label={copy.cancel}
            tone="secondary"
            arrow={false}
            onPress={() => setStep('idle')}
            testID="gpx-export-cancel"
          />
        </View>
      </EntryNotice>
    );
  }
  return (
    <View style={styles.box}>
      {step === 'idle' ? null : (
        <EntryNotice testID="gpx-export-failure" error live={false} style={styles.failure}>
          <AlpineText>{copy.failures[step]}</AlpineText>
        </EntryNotice>
      )}
      <AlpineButton label={copy.export} tone="secondary" arrow={false} onPress={start} testID="gpx-export" />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { marginTop: 16, marginBottom: 12 },
  text: { marginBottom: 12 },
  buttons: { gap: 10 },
  failure: { marginBottom: 12 },
});
