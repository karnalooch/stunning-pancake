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
  test('defaults to legacy when nothing is stored', () => {
    load().__resetMMKVMock();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { usePresentation, DEFAULT_PRESENTATION } = require('../../src/presentation/usePresentation');
    expect(DEFAULT_PRESENTATION).toBe('legacy');
    expect(usePresentation.getState().presentation).toBe('legacy');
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

  test('restores a stored alpine choice on load', () => {
    load().__resetMMKVMock();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { createAppMmkv } = require('../../src/services/mmkvStorage');
    createAppMmkv().set(KEY, 'alpine');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { usePresentation } = require('../../src/presentation/usePresentation');
    expect(usePresentation.getState().presentation).toBe('alpine');
  });

  test('unknown stored value falls back to legacy', () => {
    load().__resetMMKVMock();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { createAppMmkv } = require('../../src/services/mmkvStorage');
    createAppMmkv().set(KEY, 'garbage');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { usePresentation } = require('../../src/presentation/usePresentation');
    expect(usePresentation.getState().presentation).toBe('legacy');
  });

  test('settings exposes the switch row and the module stays out of the recording path', () => {
    const settings = fs.readFileSync(path.join(__dirname, '../../src/screens/SettingsScreen.tsx'), 'utf8');
    expect(settings).toContain('settings-new-look');
    const src = fs.readFileSync(path.join(__dirname, '../../src/presentation/usePresentation.ts'), 'utf8');
    expect(src).not.toMatch(/GpsSyncManager|gpsSyncStorage|rideSessionService|useRideLifecycle/);
  });
});
