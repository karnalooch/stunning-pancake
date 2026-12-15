import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { ALPINE_IVORY } from '../../theme/alpineIvory';

interface IvoryButtonFaceProps {
  radius: number;
  pressed: boolean;
  disabled?: boolean;
}

/** Purely decorative face; its parent owns hit testing and accessibility. */
export function IvoryButtonFace({ radius, pressed, disabled }: IvoryButtonFaceProps) {
  const tones = pressed ? ALPINE_IVORY.pressed : ALPINE_IVORY.selected;
  return (
    <View
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        StyleSheet.absoluteFill,
        { borderRadius: radius, overflow: 'hidden', backgroundColor: ALPINE_IVORY.disabledFace },
      ]}
    >
      {!disabled && (
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id="ivory-face" x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor={tones[0]} />
              <Stop offset="54%" stopColor={tones[1]} />
              <Stop offset="100%" stopColor={tones[2]} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#ivory-face)" />
        </Svg>
      )}
    </View>
  );
}
