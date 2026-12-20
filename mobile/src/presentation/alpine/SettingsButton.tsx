import React from 'react';
import { Image, Pressable, StyleSheet } from 'react-native';
import { useI18n } from '../../i18n/useI18n';
import { ALPINE_DAY, ALPINE_DAY_COMPONENT } from '../../theme/alpineIvory';
import { ALPINE_BUTTON } from '../../theme/alpineIvoryParts';
import { ALPINE_SETTINGS_ICON } from './icons';
import { alpineGradient, alpineShadow } from './styleHelpers';

/** The one way into Settings (issue 530): a round button with a chainring, top right. */
export function SettingsButton({ onPress, testID }: { onPress: () => void; testID: string }) {
  const { t } = useI18n();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={t.settings.title}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        pressed ? { filter: [{ brightness: ALPINE_BUTTON.pressedBrightness }] } : null,
      ]}
    >
      <Image accessible={false} source={ALPINE_SETTINGS_ICON} style={styles.icon} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: ALPINE_BUTTON.borderWidth,
    borderColor: ALPINE_DAY.edgeLight,
    alignItems: 'center',
    justifyContent: 'center',
    ...alpineGradient(ALPINE_DAY_COMPONENT.btnSecondaryFace),
    ...alpineShadow(ALPINE_DAY_COMPONENT.btnSecondaryShadow),
  },
  icon: { width: 24, height: 24 },
});
