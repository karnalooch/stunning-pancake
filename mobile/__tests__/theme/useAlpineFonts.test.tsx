import fs from 'fs';
import path from 'path';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

import { useFonts } from 'expo-font';

import { ALPINE_FONT_FAMILIES, useAlpineFonts, type AlpineFontsState } from '../../src/theme/useAlpineFonts';

jest.mock('expo-font', () => ({ useFonts: jest.fn() }));

const mockedUseFonts = useFonts as jest.Mock;

function renderHook(): { state: () => AlpineFontsState } {
  let latest: AlpineFontsState | undefined;
  function Probe() {
    latest = useAlpineFonts();
    return null;
  }
  act(() => {
    TestRenderer.create(<Probe />);
  });
  return {
    state: () => {
      if (!latest) throw new Error('hook did not render');
      return latest;
    },
  };
}

describe('useAlpineFonts is non-blocking (R-10)', () => {
  beforeEach(() => mockedUseFonts.mockReset());

  it('registers both Instrument Sans families', () => {
    mockedUseFonts.mockReturnValue([false, null]);
    renderHook();
    const map = mockedUseFonts.mock.calls[0][0] as Record<string, unknown>;
    expect(Object.keys(map).sort()).toEqual(
      [ALPINE_FONT_FAMILIES.bold, ALPINE_FONT_FAMILIES.regular].sort(),
    );
  });

  it('reports pending without throwing while fonts load', () => {
    mockedUseFonts.mockReturnValue([false, null]);
    expect(renderHook().state()).toEqual({ loaded: false, failed: false });
  });

  it('reports loaded', () => {
    mockedUseFonts.mockReturnValue([true, null]);
    expect(renderHook().state()).toEqual({ loaded: true, failed: false });
  });

  it('a font load ERROR does not throw and does not render as loaded', () => {
    mockedUseFonts.mockReturnValue([false, new Error('font failed to load')]);
    expect(() => renderHook()).not.toThrow();
    expect(renderHook().state()).toEqual({ loaded: false, failed: true });
  });
});

describe('AppRoot boot gate is unchanged by the new fonts', () => {
  const appRoot = fs.readFileSync(path.resolve(__dirname, '../../src/app/AppRoot.tsx'), 'utf8');

  it('splash gate depends only on the legacy fonts and the session, never on an update (#560)', () => {
    expect(appRoot).toContain('if (!fontsLoaded || auth.isLoading.get()) {');
    expect(appRoot).not.toMatch(/expo-updates|isDownloading|reloadAsync/);
  });

  it('result of useAlpineFonts is never read, so it cannot block or branch boot', () => {
    expect(appRoot).toMatch(/^\s*useAlpineFonts\(\);\s*$/m);
    expect(appRoot).not.toMatch(/=\s*useAlpineFonts\(/);
    // legacy blocking hook is still the one that defines fontsLoaded
    expect(appRoot).toMatch(/const \[fontsLoaded\] = useFonts\(\{/);
  });

  it('is called before the first early return (stable hook order)', () => {
    expect(appRoot.indexOf('useAlpineFonts();')).toBeGreaterThan(0);
    expect(appRoot.indexOf('useAlpineFonts();')).toBeLessThan(appRoot.indexOf('if (!fontsLoaded ||'));
  });
});
