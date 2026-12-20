import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { NAPIS, OBRAZ } from './tresc';

/** Says on every screen which code runs (#560, step 0). Never merged. */
export function withProba<P extends object>(App: React.ComponentType<P>) {
  return function Proba(props: P) {
    return (
      <View style={styles.all}>
        <App {...props} />
        <View style={styles.bar} pointerEvents="none">
          {OBRAZ ? <Image source={OBRAZ} style={styles.image} accessibilityLabel="PRÓBA: obrazek" /> : null}
          <Text style={styles.text}>{NAPIS}</Text>
        </View>
      </View>
    );
  };
}

const styles = StyleSheet.create({
  all: { flex: 1 },
  bar: {
    position: 'absolute', top: 2, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 8, borderRadius: 8, backgroundColor: '#ffe08a',
  },
  image: { width: 20, height: 20 },
  text: { fontSize: 12, color: '#000' },
});
