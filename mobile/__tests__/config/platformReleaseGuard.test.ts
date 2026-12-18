jest.mock('dotenv', () => ({ config: () => undefined }));

type AppConfigFn = (context: { config: Record<string, unknown> }) => Record<string, unknown>;

function loadConfig(): AppConfigFn {
  jest.resetModules();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('../../app.config.js').default as AppConfigFn;
}

describe('release-grade public env guard', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.EXPO_PUBLIC_E2E_AUTO_LOGIN;
    delete process.env.EXPO_PUBLIC_E2E_SKIP_ONBOARDING;
    delete process.env.EXPO_PUBLIC_E2E_EMAIL;
    delete process.env.EXPO_PUBLIC_E2E_PASSWORD;
    delete process.env.EXPO_PUBLIC_E2E_GPS_RECOVERY;
    delete process.env.EXPO_PUBLIC_E2E_GPS_LOST_KEY;
    delete process.env.EXPO_PUBLIC_E2E_GPS_BACKGROUND_PROOF;
    delete process.env.EXPO_PUBLIC_VISION_FIXTURES;
    delete process.env.EXPO_PUBLIC_LLM_API_KEY;
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  test('production rejects baked E2E credentials', () => {
    process.env.EAS_BUILD_PROFILE = 'production';
    process.env.EXPO_PUBLIC_E2E_PASSWORD = 'synthetic-secret';

    const config = loadConfig();

    expect(() => config({ config: {} })).toThrow(
      /forbidden public test\/secret variables: EXPO_PUBLIC_E2E_PASSWORD/,
    );
  });

  test('production rejects credential fields even when their literal value is false', () => {
    process.env.EAS_BUILD_PROFILE = 'production';
    process.env.EXPO_PUBLIC_E2E_PASSWORD = 'false';

    const config = loadConfig();

    expect(() => config({ config: {} })).toThrow(/EXPO_PUBLIC_E2E_PASSWORD/);
  });

  test('production rejects public LLM key material', () => {
    process.env.EAS_BUILD_PROFILE = 'production';
    process.env.EXPO_PUBLIC_LLM_API_KEY = 'sk-should-never-be-public';

    const config = loadConfig();

    expect(() => config({ config: {} })).toThrow(/EXPO_PUBLIC_LLM_API_KEY/);
  });

  test('production rejects the destructive lost-key E2E harness', () => {
    process.env.EAS_BUILD_PROFILE = 'production';
    process.env.EXPO_PUBLIC_E2E_GPS_LOST_KEY = 'DELETE_GPS_ENCRYPTION_KEY';
    process.env.EXPO_PUBLIC_API_URL = 'https://api.example.test';
    process.env.EXPO_PUBLIC_TELEMETRY_URL = 'https://telemetry.example.test';

    const config = loadConfig();

    expect(() => config({ config: {} })).toThrow(/EXPO_PUBLIC_E2E_GPS_LOST_KEY/);
  });

  test('production rejects the background GPS durability proof flag', () => {
    process.env.EAS_BUILD_PROFILE = 'production';
    process.env.EXPO_PUBLIC_E2E_GPS_BACKGROUND_PROOF = 'PROVE_BACKGROUND_GPS';
    process.env.EXPO_PUBLIC_API_URL = 'https://api.example.test';
    process.env.EXPO_PUBLIC_TELEMETRY_URL = 'https://telemetry.example.test';

    const config = loadConfig();

    expect(() => config({ config: {} })).toThrow(/EXPO_PUBLIC_E2E_GPS_BACKGROUND_PROOF/);
  });

  test('production rejects missing runtime endpoints', () => {
    process.env.EAS_BUILD_PROFILE = 'production';
    delete process.env.EXPO_PUBLIC_API_URL;
    delete process.env.EXPO_PUBLIC_TELEMETRY_URL;

    const config = loadConfig();

    expect(() => config({ config: {} })).toThrow(/missing required EXPO_PUBLIC_API_URL/);
  });

  test('production rejects local or insecure runtime endpoints', () => {
    process.env.EAS_BUILD_PROFILE = 'production';
    process.env.EXPO_PUBLIC_API_URL = 'http://localhost:8000';
    process.env.EXPO_PUBLIC_TELEMETRY_URL = 'https://telemetry.example.test';

    const config = loadConfig();

    expect(() => config({ config: {} })).toThrow(/HTTPS non-local EXPO_PUBLIC_API_URL/);
  });

  test.each([
    'https://127.2',
    'https://%31%32%37.0.0.2',
    'https://127.0.0.1',
    'https://2130706433',
    'https://0x7f.1',
    'https://[::1]',
    'https://10.0.0.5:8443',
    'https://printer.local',
    'https://app.localhost',
  ])('production rejects ambiguous or local endpoint %s in either variable', (endpoint) => {
    process.env.EAS_BUILD_PROFILE = 'production';
    for (const [api, telemetry, key] of [
      [endpoint, 'https://telemetry.example.test', 'EXPO_PUBLIC_API_URL'],
      ['https://api.example.test', endpoint, 'EXPO_PUBLIC_TELEMETRY_URL'],
    ]) {
      process.env.EXPO_PUBLIC_API_URL = api;
      process.env.EXPO_PUBLIC_TELEMETRY_URL = telemetry;
      const config = loadConfig();
      expect(() => config({ config: {} })).toThrow(
        new RegExp(`HTTPS non-local ${key}`),
      );
    }
  });

  test('production accepts clean runtime endpoints', () => {
    process.env.EAS_BUILD_PROFILE = 'production';
    process.env.EXPO_PUBLIC_API_URL = 'https://api.example.test';
    process.env.EXPO_PUBLIC_TELEMETRY_URL = 'https://telemetry.example.test';

    const config = loadConfig();
    const resolved = config({ config: {} }) as { extra?: Record<string, unknown> };

    expect(resolved.extra?.EXPO_PUBLIC_API_URL).toBe('https://api.example.test');
    expect(resolved.extra?.EXPO_PUBLIC_TELEMETRY_URL).toBe('https://telemetry.example.test');
  });
});
