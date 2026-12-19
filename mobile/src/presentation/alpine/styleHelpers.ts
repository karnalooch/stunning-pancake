import type { BoxShadowValue, ViewStyle } from 'react-native';
import { ALPINE_MAX_WIDTH } from '../../theme/alpineIvoryParts';
import type { AlpineGradient, AlpineShadow } from '../../theme/alpineIvory';

/**
 * CSS `linear-gradient` string for `experimental_backgroundImage`
 * (React Native 0.83; no gradient dependency is added).
 */
export function alpineGradient(gradient: AlpineGradient, angle?: `${number}deg`): ViewStyle {
  const stops = gradient.colors.map((color, index) => {
    const at = gradient.locations?.[index];
    return at === undefined ? color : `${color} ${Math.round(at * 100)}%`;
  });
  return { experimental_backgroundImage: `linear-gradient(${[...(angle ? [angle] : []), ...stops].join(', ')})` };
}

/** Normalised CSS shadow layers → React Native `boxShadow`. */
export function alpineShadow(layers: readonly AlpineShadow[]): ViewStyle {
  const boxShadow: BoxShadowValue[] = layers.map((layer) => ({
    offsetX: layer.x,
    offsetY: layer.y,
    blurRadius: layer.blur,
    color: layer.color,
    ...(layer.spread ? { spreadDistance: layer.spread } : {}),
    ...(layer.inset ? { inset: true } : {}),
  }));
  return { boxShadow };
}

/** Width of the prototype column (`container-type: inline-size`), the `cqw` base. */
export function alpineColumnWidth(windowWidth: number): number {
  return Math.min(windowWidth, ALPINE_MAX_WIDTH);
}
