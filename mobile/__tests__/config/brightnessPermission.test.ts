/**
 * The brightness slider needs no permission (#704). The library brings none in its manifest, its
 * config plugin would add WRITE_SETTINGS, and the app config keeps that one out of every build.
 */
import fs from 'fs';
import path from 'path';

jest.mock('dotenv', () => ({ config: () => undefined }));

const WRITE_SETTINGS = 'android.permission.WRITE_SETTINGS';

interface Config {
  plugins: (string | [string, unknown])[];
  android: { permissions: string[]; blockedPermissions: string[] };
}

const appConfig = (): Config => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const make = require('../../app.config.js').default as (context: { config: object }) => Config;
  return make({ config: {} });
};

test('WRITE_SETTINGS is blocked and not asked for, and the config plugin is not used', () => {
  const { android, plugins } = appConfig();
  expect(android.blockedPermissions).toContain(WRITE_SETTINGS);
  expect(android.permissions.join()).not.toContain('WRITE_SETTINGS');
  expect(plugins.map((plugin) => (Array.isArray(plugin) ? plugin[0] : plugin))).not.toContain('expo-brightness');
});

test('the Android manifest of the library itself asks for nothing', () => {
  const root = path.dirname(require.resolve('expo-brightness/package.json'));
  const manifest = fs.readFileSync(path.join(root, 'android/src/main/AndroidManifest.xml'), 'utf8');
  expect(manifest).not.toContain('uses-permission');
});
