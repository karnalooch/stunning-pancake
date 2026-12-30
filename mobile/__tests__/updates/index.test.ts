/** index.ts: the app is registered also when the updates cannot even start (#560). */
const mockRegister = jest.fn();
const mockStart = jest.fn();
const mockReady = jest.fn();
jest.mock('expo', () => ({ registerRootComponent: (root: unknown) => mockRegister(root) }));
jest.mock('react-native-gesture-handler', () => ({}));
jest.mock('../../src/security/installRedaction', () => ({}));
jest.mock('../../src/theme/unistylesSetup', () => ({}));
jest.mock('../../App', () => ({ __esModule: true, default: 'App' }));
jest.mock('../../src/updates/appUpdate', () => ({ startAppUpdates: () => mockStart() }));
jest.mock('../../src/updates/withAppUpdates', () => ({ withAppUpdates: (app: unknown) => ['with updates', app] }));
jest.mock('../../src/services/rideDeliveryTask', () => ({}));
jest.mock('../../src/services/routeGuideBehind', () => ({}));
jest.mock('../../src/services/recordedTrail', () => ({}));
jest.mock('../../src/services/crashReload', () => ({ installCrashReload: () => undefined }));
jest.mock('../../src/bootstrap/startMarks', () => ({ noteCodeReady: () => mockReady() }));
jest.mock('../../src/services/gpxExport', () => ({ clearGpxExports: () => undefined }));
jest.mock('../../src/bootstrap/e2eGpsLostKeyHarness', () => ({ runE2eGpsLostKeyHarnessIfEnabled: async () => undefined }));
jest.mock('../../src/bootstrap/e2eGpsBackgroundHarness', () => ({
  runE2eGpsBackgroundHarnessIfEnabled: async () => undefined,
}));

test.each([
  ['start', () => undefined],
  ['throw', () => { throw new Error('updates'); }],
])('updates %s: the app is registered once', (_name, start) => {
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  mockRegister.mockClear();
  mockReady.mockClear();
  mockStart.mockReset().mockImplementation(start);
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('../../index');
  });
  expect(mockStart).toHaveBeenCalledTimes(1);
  expect(mockReady).toHaveBeenCalledTimes(1);
  expect(mockRegister.mock.calls).toEqual([[['with updates', 'App']]]);
});
