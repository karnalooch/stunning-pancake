import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import { useI18n } from '../../../i18n/useI18n';
import { AlpineText } from '../../../presentation/alpine/AlpineText';
import { HapticService } from '../../../services/HapticService';
import { ALPINE_DAY, ALPINE_NIGHT_RIDE, ALPINE_RADIUS } from '../../../theme/alpineIvory';
import { ALPINE_NOTICE } from '../../../theme/alpineIvoryParts';

interface AlpineRecoveryBannerProps {
  visible: boolean;
  busy?: boolean;
  night?: boolean;
  onPress: () => void;
}

/** Same behaviour, text and label as `GpsRecoveryBanner`; only the look differs. */
export const AlpineRecoveryBanner: React.FC<AlpineRecoveryBannerProps> = ({
  visible,
  busy = false,
  night = false,
  onPress,
}) => {
  const { t } = useI18n();
  if (!visible) return null;
  const ink = night ? ALPINE_NIGHT_RIDE.ink : ALPINE_DAY.ink;
  return (
    <Pressable
      testID="ride-gps-recovery"
      accessibilityRole="button"
      accessibilityLabel={t.gps.recoveryA11y}
      accessibilityState={{ disabled: busy, busy }}
      disabled={busy}
      onPress={() => {
        HapticService.trigger('button_press');
        onPress();
      }}
      style={({ pressed }) => [
        styles.banner,
        night
          ? { backgroundColor: ALPINE_NIGHT_RIDE.speedFace, borderColor: ALPINE_NIGHT_RIDE.chip.pausedInk }
          : { backgroundColor: ALPINE_DAY.field, borderColor: ALPINE_DAY.label },
        pressed ? styles.pressed : null,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={ink} />
      ) : (
        <AlpineText variant="label" color={ink}>
          {t.gps.recovery}
        </AlpineText>
      )}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  banner: {
    minHeight: 48,
    justifyContent: 'center',
    marginTop: 12,
    padding: ALPINE_NOTICE.padding,
    borderWidth: 1,
    borderLeftWidth: ALPINE_NOTICE.borderLeftWidth,
    borderRadius: ALPINE_RADIUS.field,
  },
  pressed: { opacity: 0.85 },
});
