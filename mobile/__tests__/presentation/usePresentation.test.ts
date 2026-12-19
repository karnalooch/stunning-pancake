import * as fs from 'fs';
import * as path from 'path';

/** The look the app starts with: what is stored on the phone, and how the build was made. */
function lookAtStart(stored: string | null, flag?: string): string {
  jest.resetModules();
  if (flag === undefined) delete process.env.EXPO_PUBLIC_OLD_LOOK;
  else process.env.EXPO_PUBLIC_OLD_LOOK = flag;
  /* eslint-disable @typescript-eslint/no-require-imports */
  require('react-native-mmkv').__resetMMKVMock();
  if (stored) require('../../src/services/mmkvStorage').createAppMmkv().set('presentation-mode', stored);
  return require('../../src/presentation/usePresentation').usePresentation.getState().presentation;
  /* eslint-enable @typescript-eslint/no-require-imports */
}

afterEach(() => {
  delete process.env.EXPO_PUBLIC_OLD_LOOK;
});

describe('usePresentation', () => {
  test.each([null, 'legacy', 'alpine', 'garbage'])('always the new look, also with %s stored on the phone', (stored) => {
    expect(lookAtStart(stored)).toBe('alpine');
  });

  test.each(['', 'false', '1', 'TRUE'])('flag "%s" does not bring the old look back', (flag) => {
    expect(lookAtStart('legacy', flag)).toBe('alpine');
  });

  test('only an explicit build flag brings the old look back', () => {
    expect(lookAtStart(null, 'true')).toBe('legacy');
    expect(lookAtStart('alpine', 'true')).toBe('legacy');
  });

  test('no screen offers a switch, and the module stays out of the recording path', () => {
    const src = path.join(__dirname, '../../src');
    const offering = (fs.readdirSync(src, { recursive: true }) as string[])
      .filter((file) => /\.tsx?$/.test(file))
      .filter((file) => /settings-new-look|newLook|setPresentation/.test(fs.readFileSync(path.join(src, file), 'utf8')));
    expect(offering).toEqual([]);
    const module = fs.readFileSync(path.join(src, 'presentation/usePresentation.ts'), 'utf8');
    expect(module).not.toMatch(/GpsSyncManager|gpsSyncStorage|rideSessionService|useRideLifecycle/);
  });
});
