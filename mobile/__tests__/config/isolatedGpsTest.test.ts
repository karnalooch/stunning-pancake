jest.mock('dotenv', () => ({ config: () => undefined }));

type Resolved = {
  name: string; scheme: string; android: { package: string }; ios: { bundleIdentifier: string };
  updates: { enabled: boolean }; extra: Record<string, unknown>;
};
function resolve() {
  jest.resetModules();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('../../app.config.js').default({ config: {} }) as Resolved;
}

describe('isolated real GPS test profile', () => {
  const old = process.env;
  beforeEach(() => {
    process.env = { NODE_ENV: 'test',
      EAS_BUILD_PROFILE: 'pilot-local', MOBILE_RUNTIME_ACCEPTANCE: 'true',
      MOBILE_ISOLATED_GPS_TEST: 'true', EXPO_PUBLIC_API_URL: 'http://localhost:8000',
      EXPO_PUBLIC_TELEMETRY_URL: 'http://localhost:8001',
      EXPO_PUBLIC_VISION_FIXTURES: 'false', EXPO_PUBLIC_ENABLE_FIREBASE: 'false',
    };
  });
  afterAll(() => { process.env = old; });

  test('distinct identity, no OTA, live synthetic endpoint', () => {
    const c = resolve();
    expect(c.name).toBe('4VELO TEST');
    expect(c.scheme).toBe('fourvelo-test');
    expect(c.android.package).toBe('com.sport.athlete.test');
    expect(c.ios.bundleIdentifier).toBe('com.sport.athlete.test');
    expect(c.updates.enabled).toBe(false);
    expect(c.extra.isolatedGpsTest).toBe(true);
    expect(c.extra.EXPO_PUBLIC_API_URL).toBe('http://localhost:8000');
    expect(c.extra.EXPO_PUBLIC_TELEMETRY_URL).toBe('http://localhost:8001');
    expect(c.extra.EXPO_PUBLIC_VISION_FIXTURES).toBe('false');
  });
  test.each(['production', 'preview', 'development', ''])('rejects wrong profile %s', profile => {
    process.env.EAS_BUILD_PROFILE = profile;
    if (profile === 'production') {
      process.env.EXPO_PUBLIC_API_URL = 'https://api.example.test';
      process.env.EXPO_PUBLIC_TELEMETRY_URL = 'https://telemetry.example.test';
    }
    expect(resolve).toThrow(/requires explicit true/);
  });
  test('rejects missing runtime acceptance and malformed opt-in', () => {
    delete process.env.MOBILE_RUNTIME_ACCEPTANCE;
    expect(resolve).toThrow(/requires explicit true/);
    process.env.MOBILE_RUNTIME_ACCEPTANCE = 'true';
    process.env.MOBILE_ISOLATED_GPS_TEST = '1';
    expect(resolve).toThrow(/requires explicit true/);
  });
  test.each(['https://api.example.test', 'http://127.0.0.1:8000', 'http://localhost:8000@evil.test', 'http://localhost:8000/',''])('rejects nonexact API endpoint %s', endpoint => {
    process.env.EXPO_PUBLIC_API_URL = endpoint;
    expect(resolve).toThrow(/exact EXPO_PUBLIC_API_URL/);
  });
  test('rejects nonexact telemetry endpoint', () => {
    process.env.EXPO_PUBLIC_TELEMETRY_URL = 'http://localhost:8000';
    expect(resolve).toThrow(/exact EXPO_PUBLIC_TELEMETRY_URL/);
  });
  test.each([
    'EXPO_PUBLIC_ENABLE_FIREBASE', 'EXPO_PUBLIC_VISION_FIXTURES', 'EXPO_PUBLIC_SOCIAL_LOGIN',
    'EXPO_PUBLIC_E2E_AUTO_LOGIN', 'EXPO_PUBLIC_E2E_SKIP_ONBOARDING',
    'EXPO_PUBLIC_E2E_GPS_RECOVERY', 'EXPO_PUBLIC_E2E_GPS_LOST_KEY',
    'EXPO_PUBLIC_E2E_GPS_BACKGROUND_PROOF', 'EXPO_PUBLIC_E2E_EMAIL',
    'EXPO_PUBLIC_E2E_PASSWORD', 'EXPO_PUBLIC_LLM_API_KEY', 'EXPO_PUBLIC_TELEMETRY_WS_INGEST',
  ])('rejects forbidden %s', key => {
    process.env[key] = 'true';
    expect(resolve).toThrow(new RegExp(`forbids ${key}`));
  });
  test('ordinary canonical fixture and production identities remain unchanged', () => {
    delete process.env.MOBILE_ISOLATED_GPS_TEST;
    process.env.EXPO_PUBLIC_VISION_FIXTURES = 'true';
    expect(resolve().android.package).toBe('com.sport.athlete');
    expect(resolve().scheme).toBe('fourvelo');
    expect(resolve().updates.enabled).toBe(false);
    process.env.EAS_BUILD_PROFILE = 'production';
    delete process.env.MOBILE_RUNTIME_ACCEPTANCE;
    process.env.EXPO_PUBLIC_VISION_FIXTURES = 'false';
    process.env.EXPO_PUBLIC_API_URL = 'https://api.example.test';
    process.env.EXPO_PUBLIC_TELEMETRY_URL = 'https://telemetry.example.test';
    expect(resolve().name).toBe('4VELO');
    expect(resolve().android.package).toBe('com.sport.athlete');
    expect(resolve().updates.enabled).toBe(true);
  });
});
