import React, { useSyncExternalStore } from 'react';
import { AppState, ScrollView, StyleSheet } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useMapsSwitch } from '../map/mapsSwitch';
import { MapsOff } from './MapsOff';

const subscribe = (changed: () => void) => {
  const change = AppState.addEventListener('change', changed);
  return () => change.remove();
};
const inFront = () => AppState.currentState !== 'background';

/**
 * Stands around every MapLibre map; without it a map must not be drawn (`mapGate.test.tsx`).
 * The map exists only with the maps turned on, on the screen the rider sees and with the app in
 * front, so nothing is asked of the provider at any other time.
 */
export function MapGate({
  children,
  off,
}: {
  children: React.ReactElement;
  /** Shown while the maps are off, instead of the reason and the button that fill the place. */
  off?: React.ReactElement;
}) {
  const on = useMapsSwitch((s) => s.on);
  const focused = useIsFocused();
  const front = useSyncExternalStore(subscribe, inFront, inFront);
  if (!on) {
    return (
      off ?? (
        <ScrollView contentContainerStyle={styles.off}>
          <MapsOff />
        </ScrollView>
      )
    );
  }
  return focused && front ? children : null;
}

const styles = StyleSheet.create({ off: { flexGrow: 1, justifyContent: 'center' } });
