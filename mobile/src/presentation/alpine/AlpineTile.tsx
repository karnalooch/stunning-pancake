import React from 'react';
import { Pressable, StyleSheet, View, type AccessibilityRole, type AccessibilityState, type StyleProp, type ViewStyle } from 'react-native';
import { ALPINE_DAY, ALPINE_DAY_COMPONENT, ALPINE_RADIUS } from '../../theme/alpineIvory';
import { ALPINE_PAD } from '../../theme/alpineIvoryParts';
import { alpineGradient, alpineShadow } from './styleHelpers';

export interface AlpineTileProps {
  children?: React.ReactNode;
  /** When set the tile is an interactive element (DS03-D08). */
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityRole?: AccessibilityRole;
  accessibilityState?: AccessibilityState;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

const tileStyle: ViewStyle = {
  minHeight: 48,
  borderWidth: 1,
  borderColor: ALPINE_DAY.edgeLight,
  borderRadius: ALPINE_RADIUS.tile,
  paddingVertical: ALPINE_PAD.tile.vertical,
  paddingHorizontal: ALPINE_PAD.tile.horizontal,
  ...alpineGradient(ALPINE_DAY_COMPONENT.cardFace),
  ...alpineShadow([ALPINE_DAY_COMPONENT.shadowE2]),
};

/** `.tile`: card face, light edge, e2 shadow. */
export const AlpineTile: React.FC<AlpineTileProps> = ({
  children,
  onPress,
  accessibilityLabel,
  accessibilityRole,
  accessibilityState,
  testID,
  style,
}) => {
  if (onPress) {
    return (
      <Pressable
        testID={testID}
        accessibilityRole={accessibilityRole ?? 'button'}
        accessibilityLabel={accessibilityLabel}
        accessibilityState={accessibilityState}
        onPress={onPress}
        style={[styles.tile, style]}
      >
        {children}
      </Pressable>
    );
  }
  return (
    <View testID={testID} accessibilityLabel={accessibilityLabel} style={[styles.tile, style]}>
      {children}
    </View>
  );
};

const styles = StyleSheet.create({ tile: tileStyle });
