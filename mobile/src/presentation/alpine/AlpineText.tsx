import React from 'react';
import { Text, useWindowDimensions, type TextProps, type TextStyle } from 'react-native';
import { ALPINE_DAY, ALPINE_FONT_FAMILY, ALPINE_TYPE } from '../../theme/alpineIvory';
import { ALPINE_TITLE_LINE_HEIGHT } from '../../theme/alpineIvoryParts';
import { alpineColumnWidth } from './styleHelpers';

export type AlpineTextVariant = 'title' | 'body' | 'label' | 'caption';

export interface AlpineTextProps extends TextProps {
  variant?: AlpineTextVariant;
  /** Overrides the day ink (e.g. night RIDE). */
  color?: string;
}

/**
 * `h1`: `min(clamp(2rem, 10cqw, 2.7rem), 10cqw)`,
 * tracking `--av-tracking-display`. Other sizes are the prototype's `1rem`
 * body, `.94rem` caption (`.av-reason`).
 */
function titleSize(columnWidth: number): number {
  const cqw = columnWidth * 0.1;
  return Math.min(Math.max(32, Math.min(cqw, 43.2)), cqw);
}

export const AlpineText: React.FC<AlpineTextProps> = ({
  variant = 'body',
  color = ALPINE_DAY.ink,
  style,
  allowFontScaling = true,
  accessibilityRole,
  ...rest
}) => {
  const { width } = useWindowDimensions();
  let variantStyle: TextStyle;
  switch (variant) {
    case 'title': {
      const size = titleSize(alpineColumnWidth(width));
      variantStyle = {
        fontFamily: ALPINE_FONT_FAMILY.bold,
        fontSize: size,
        lineHeight: size * ALPINE_TITLE_LINE_HEIGHT,
        letterSpacing: size * ALPINE_TYPE.trackingDisplay,
      };
      break;
    }
    case 'label':
      variantStyle = {
        fontFamily: ALPINE_FONT_FAMILY.bold,
        fontSize: 16,
        lineHeight: 16 * ALPINE_TYPE.leadingBody,
      };
      break;
    case 'caption':
      variantStyle = {
        fontFamily: ALPINE_FONT_FAMILY.regular,
        fontSize: 15.04,
        lineHeight: 15.04 * ALPINE_TYPE.leadingBody,
      };
      break;
    default:
      variantStyle = {
        fontFamily: ALPINE_FONT_FAMILY.regular,
        fontSize: 16,
        lineHeight: 16 * ALPINE_TYPE.leadingBody,
      };
  }
  return (
    <Text
      accessibilityRole={accessibilityRole ?? (variant === 'title' ? 'header' : undefined)}
      allowFontScaling={allowFontScaling}
      style={[variantStyle, { color }, style]}
      {...rest}
    />
  );
};
