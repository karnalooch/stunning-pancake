import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ALPINE_DAY, ALPINE_DAY_COMPONENT } from '../../theme/alpineIvory';
import { ALPINE_CLUB } from '../../theme/alpineIvoryParts';
import { AlpineText } from './AlpineText';
import { alpineGradient } from './styleHelpers';

interface ConfirmSheetProps {
  testID: string;
  title: string;
  body: string;
  /** The back button of Android and a touch beside the sheet: the answer "no". */
  onClose: () => void;
  /** The answers; they stay in sight, only the text above them scrolls. */
  children: React.ReactNode;
}

/** A question at the bottom of the screen, over a veil. */
export function ConfirmSheet({ testID, title, body, onClose, children }: ConfirmSheetProps) {
  return (
    <Modal visible transparent onRequestClose={onClose}>
      <View style={styles.veil}>
        <Pressable testID={`${testID}-veil`} accessible={false} style={StyleSheet.absoluteFill} onPress={onClose} />
        <SafeAreaView testID={testID} edges={['bottom']} style={styles.sheet} accessibilityViewIsModal>
          <ScrollView style={styles.shrink} contentContainerStyle={styles.text}>
            <AlpineText variant="label" accessibilityRole="header" style={styles.title}>
              {title}
            </AlpineText>
            <AlpineText>{body}</AlpineText>
          </ScrollView>
          {children}
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  veil: { flex: 1, justifyContent: 'flex-end', backgroundColor: ALPINE_CLUB.scrim },
  sheet: {
    maxHeight: '92%',
    margin: 8,
    gap: 8,
    padding: 18,
    borderWidth: 2,
    borderColor: ALPINE_DAY.edgeLight,
    borderRadius: 26,
    backgroundColor: ALPINE_DAY.bgTop,
    ...alpineGradient(ALPINE_DAY_COMPONENT.cardFace),
  },
  shrink: { flexShrink: 1 },
  text: { gap: 8 },
  title: { fontSize: 22, lineHeight: 30 },
});
