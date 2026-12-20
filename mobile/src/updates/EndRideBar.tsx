import React from 'react';
import { Platform, StatusBar, StyleSheet } from 'react-native';
import { ALPINE_DAY } from '../theme/alpineIvory';
import { areUpdatesOn, useAppUpdate } from './appUpdate';
import { EndOpenRide } from './EndOpenRide';

/** After a crash: the screens that usually end a ride are gone. Stands next to the app, like AppUpdateBar. */
export function EndRideBar() {
  const crashed = useAppUpdate((s) => s.crashed);
  if (!crashed) return null;
  // The bar with the fix stands above and already leaves room for the status bar.
  return <EndOpenRide testID="crash-end-ride" style={[styles.bar, areUpdatesOn() ? null : styles.underStatusBar]} />;
}

const styles = StyleSheet.create({
  bar: {
    paddingVertical: 8,
    paddingHorizontal: 20,
    backgroundColor: ALPINE_DAY.bgTop,
    borderBottomWidth: 2,
    borderBottomColor: ALPINE_DAY.label,
  },
  underStatusBar: { paddingTop: (Platform.OS === 'android' ? (StatusBar.currentHeight ?? 0) : 44) + 8 },
});
