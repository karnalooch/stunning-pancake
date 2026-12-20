import React from 'react';
import { Platform, Pressable, StatusBar, StyleSheet, Text, View } from 'react-native';
import { useI18n } from '../i18n/useI18n';
import { ALPINE_DAY, ALPINE_FONT_FAMILY } from '../theme/alpineIvory';
import { areUpdatesOn, checkForFix, hideFix, installFix, useAppUpdate } from './appUpdate';

/**
 * "A fix is available" above the whole app: also over the sign-in, the loading and the crash
 * screen. Plain React Native on purpose, so that it works when the screens do not.
 * Nothing here during a ride, unless the app has crashed.
 */
export function AppUpdateBar() {
  const copy = useI18n((s) => s.t).appUpdate;
  const { fix, step, result, hidden, crashed, rideOpen } = useAppUpdate();
  // The restart screen covers the bar and says it.
  if (!areUpdatesOn() || step === 'restarting') return null;
  if (rideOpen ? !crashed : !crashed && (hidden || (fix === null && result === null))) return null;

  const busy = step !== 'idle';
  const said =
    step === 'downloading'
      ? copy.downloading
      : rideOpen
        ? copy.afterRide
        : result
          ? copy[result]
          : fix !== null
            ? copy.available
            : step === 'checking'
              ? copy.checking
              : null;

  return (
    <View testID="app-update-bar" style={styles.bar}>
      {said ? (
        <Text testID="app-update-text" accessibilityLiveRegion="polite" style={styles.text}>
          {said}
        </Text>
      ) : null}
      {busy || rideOpen ? null : (
        <View style={styles.actions}>
          {fix !== null ? (
            <Action
              strong
              testID="app-update-install"
              label={result === 'installFailed' ? copy.again : copy.install}
              hint={copy.restartHint}
              onPress={() => void installFix()}
            />
          ) : crashed ? (
            <Action strong testID="app-update-check" label={copy.check} onPress={() => void checkForFix({ asked: true })} />
          ) : null}
          {crashed ? null : <Action testID="app-update-later" label={fix === null ? copy.close : copy.later} onPress={hideFix} />}
        </View>
      )}
    </View>
  );
}

function Action({ label, hint, strong, testID, onPress }: {
  label: string;
  hint?: string;
  strong?: boolean;
  testID: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={onPress}
      style={styles.action}
    >
      <Text style={[styles.text, styles.link, strong ? styles.strong : null]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    paddingTop: (Platform.OS === 'android' ? (StatusBar.currentHeight ?? 0) : 44) + 8,
    paddingBottom: 8,
    paddingHorizontal: 20,
    backgroundColor: ALPINE_DAY.bgTop,
    borderBottomWidth: 2,
    borderBottomColor: ALPINE_DAY.label,
  },
  text: { fontFamily: ALPINE_FONT_FAMILY.regular, fontSize: 16, lineHeight: 22, color: ALPINE_DAY.ink },
  actions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 24 },
  action: { minHeight: 48, minWidth: 48, maxWidth: '100%', justifyContent: 'center' },
  link: { textDecorationLine: 'underline' },
  strong: { fontFamily: ALPINE_FONT_FAMILY.bold },
});
