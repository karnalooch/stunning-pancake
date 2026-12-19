import * as fs from 'fs';
import * as path from 'path';

const KEY = 'presentation-mode';

function load() {
  jest.resetModules();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mmkv = require('react-native-mmkv') as { __resetMMKVMock: () => void };
  return mmkv;
}

describe('usePresentation (#424 PR-05)', () => {
  test('defaults to the new look when nothing is stored (fresh install, or an update of a phone that never used the switch)', () => {
    load().__resetMMKVMock();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { usePresentation, DEFAULT_PRESENTATION } = require('../../src/presentation/usePresentation');
    expect(DEFAULT_PRESENTATION).toBe('alpine');
    expect(usePresentation.getState().presentation).toBe('alpine');
  });

  test('writes the choice to MMKV', () => {
    load().__resetMMKVMock();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { usePresentation } = require('../../src/presentation/usePresentation');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { createAppMmkv } = require('../../src/services/mmkvStorage');
    usePresentation.getState().setPresentation('alpine');
    expect(usePresentation.getState().presentation).toBe('alpine');
    expect(createAppMmkv().getString(KEY)).toBe('alpine');
    usePresentation.getState().setPresentation('legacy');
    expect(createAppMmkv().getString(KEY)).toBe('legacy');
  });

  test.each(['alpine', 'legacy'])('a stored %s choice wins over the default', (stored) => {
    load().__resetMMKVMock();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { createAppMmkv } = require('../../src/services/mmkvStorage');
    createAppMmkv().set(KEY, stored);
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { usePresentation } = require('../../src/presentation/usePresentation');
    expect(usePresentation.getState().presentation).toBe(stored);
  });

  test('unknown stored value falls back to the default', () => {
    load().__resetMMKVMock();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { createAppMmkv } = require('../../src/services/mmkvStorage');
    createAppMmkv().set(KEY, 'garbage');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { usePresentation } = require('../../src/presentation/usePresentation');
    expect(usePresentation.getState().presentation).toBe('alpine');
  });

  test('settings exposes the switch row and the module stays out of the recording path', () => {
    const settings = fs.readFileSync(path.join(__dirname, '../../src/screens/SettingsScreen.tsx'), 'utf8');
    expect(settings).toContain('settings-new-look');
    const src = fs.readFileSync(path.join(__dirname, '../../src/presentation/usePresentation.ts'), 'utf8');
    expect(src).not.toMatch(/GpsSyncManager|gpsSyncStorage|rideSessionService|useRideLifecycle/);
  });
});
