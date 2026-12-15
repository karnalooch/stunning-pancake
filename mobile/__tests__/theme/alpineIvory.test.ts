import { ALPINE_IVORY, isAlpineIvoryDaylight } from '../../src/theme/alpineIvory';
import { grandPrixTheme } from '../../src/theme/grandPrix';
import { grandPrixNightTheme } from '../../src/theme/grandPrixNight';

function luminance(hex: string): number {
  const channel = (offset: number) => {
    const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

function contrast(a: string, b: string): number {
  const values = [luminance(a), luminance(b)];
  return (Math.max(...values) + 0.05) / (Math.min(...values) + 0.05);
}

describe('Alpine Ivory start and navigation controls', () => {
  it('uses the daylight face without recolouring the existing night chrome', () => {
    expect(isAlpineIvoryDaylight(grandPrixTheme.colors)).toBe(true);
    expect(isAlpineIvoryDaylight(grandPrixNightTheme.colors)).toBe(false);
  });

  it('keeps label contrast at every enabled face stop and on the shell', () => {
    for (const face of [...ALPINE_IVORY.selected, ...ALPINE_IVORY.pressed]) {
      expect(contrast(ALPINE_IVORY.ink, face)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(ALPINE_IVORY.mutedInk, ALPINE_IVORY.shell)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(ALPINE_IVORY.mutedInk, ALPINE_IVORY.disabledFace)).toBeGreaterThanOrEqual(4.5);
  });
});
