/* eslint-env jest */
/**
 * The bridge to Android's WorkManager (#758) and the parts of it that must fit expo-task-manager.
 * RideDeliveryRuns.kt runs on a plain JVM; it needs `kotlinc`, which the CI runner has. Without
 * it that test is skipped, in CI it fails.
 */
import { execFileSync, spawnSync } from 'child_process';
import { mkdtempSync, readFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

const MODULE = join(__dirname, '../../modules/ride-delivery');
const KOTLIN = join(MODULE, 'android/src/main/java/com/fourvelo/ridedelivery');

const mockNative = {
  schedule: jest.fn(async (_task: string) => true),
  cancel: jest.fn(async (_task: string) => undefined),
  finished: jest.fn((_run: string, _done: boolean) => undefined),
};
let mockOs = 'android';
jest.mock('expo', () => ({ requireOptionalNativeModule: () => mockNative }));
jest.mock('react-native', () => ({
  Platform: {
    get OS() {
      return mockOs;
    },
  },
}));

type Work = typeof import('../../src/services/rideDeliveryWork');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const work = require('../../src/services/rideDeliveryWork') as Work;

beforeEach(() => {
  mockOs = 'android';
  jest.clearAllMocks();
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => jest.restoreAllMocks());

test('the app asks for the task that rideDeliveryTask.ts defines, and passes on the answers', () => {
  work.scheduleRideDelivery();
  work.cancelRideDelivery();
  work.reportRideDeliveryRun('run-1', false);
  expect(mockNative.schedule).toHaveBeenCalledWith(work.RIDE_DELIVERY_TASK);
  expect(mockNative.cancel).toHaveBeenCalledWith(work.RIDE_DELIVERY_TASK);
  expect(mockNative.finished).toHaveBeenCalledWith('run-1', false);
  expect(readFileSync(join(__dirname, '../../src/services/rideDeliveryTask.ts'), 'utf8')).toMatch(
    /TaskManager\.defineTask\(RIDE_DELIVERY_TASK,/,
  );
});

test('a failure of the native part never reaches the ride', async () => {
  mockNative.schedule.mockRejectedValueOnce(new Error('no task manager'));
  mockNative.cancel.mockRejectedValueOnce(new Error('no task manager'));
  mockNative.finished.mockImplementationOnce(() => {
    throw new Error('gone');
  });
  expect(() => work.scheduleRideDelivery()).not.toThrow();
  expect(() => work.cancelRideDelivery()).not.toThrow();
  expect(() => work.reportRideDeliveryRun('run-1', true)).not.toThrow();
  await new Promise((r) => setImmediate(r));
  expect(console.warn).toHaveBeenCalledTimes(2);
});

test('not on Android: nothing is asked', () => {
  mockOs = 'ios';
  work.scheduleRideDelivery();
  work.cancelRideDelivery();
  work.reportRideDeliveryRun('run-1', true);
  expect(mockNative.schedule).not.toHaveBeenCalled();
  expect(mockNative.cancel).not.toHaveBeenCalled();
  expect(mockNative.finished).not.toHaveBeenCalled();
});

test('the task is defined before anything else runs: Android may start the app only for it', () => {
  const index = readFileSync(join(__dirname, '../../index.ts'), 'utf8');
  expect(index.indexOf("import './src/services/rideDeliveryTask';")).toBeGreaterThan(-1);
  expect(index.indexOf("import './src/services/rideDeliveryTask';")).toBeLessThan(index.indexOf("import App from './App';"));
});

test('the native part fits expo-task-manager and is turned on', () => {
  const { android } = JSON.parse(readFileSync(join(MODULE, 'expo-module.config.json'), 'utf8'));
  expect(android.modules).toEqual(['com.fourvelo.ridedelivery.RideDeliveryModule']);
  // The worker wakes the task through the receiver of expo-task-manager, by its name.
  const manifest = readFileSync(require.resolve('expo-task-manager/android/src/main/AndroidManifest.xml'), 'utf8');
  const receiver = /<receiver\s+android:name="([^"]+)"/.exec(manifest)?.[1];
  const kotlin = readFileSync(join(KOTLIN, 'RideDeliveryWork.kt'), 'utf8');
  expect(receiver).toBe('expo.modules.taskManager.TaskBroadcastReceiver');
  expect(kotlin).toContain(`TASK_RECEIVER = "${receiver}"`);
  // The action with which expo-task-manager hands the intent to the consumer of the task.
  const javaReceiver = readFileSync(
    require.resolve('expo-task-manager/android/src/main/java/expo/modules/taskManager/TaskBroadcastReceiver.java'),
    'utf8',
  );
  expect(javaReceiver).toContain(`INTENT_ACTION = "${receiver}";`);
  expect(kotlin).toContain('Intent(TASK_RECEIVER, data)');
  // Only with a network, and one piece of work at a time.
  expect(kotlin).toContain('setRequiredNetworkType(NetworkType.CONNECTED)');
  expect(kotlin).toMatch(/enqueueUniqueWork\(NAME, ExistingWorkPolicy\.KEEP,/);
});

test('a task that is unregistered takes its waiting work with it', () => {
  const kotlin = readFileSync(join(KOTLIN, 'RideDeliveryConsumer.kt'), 'utf8');
  const didUnregister = /override fun didUnregister\(\) \{([\s\S]*?)\r?\n {2}\}/.exec(kotlin)?.[1];
  expect(didUnregister).toContain('RideDeliveryWork.cancel(');
});

(spawnSync('kotlinc', ['-version']).status === 0 || process.env.CI ? test : test.skip)(
  'runs, answers and the waits between the tries',
  () => {
    const out = mkdtempSync(join(tmpdir(), 'ride-delivery-'));
    try {
      const jar = join(out, 'test.jar');
      execFileSync('kotlinc', [
        join(KOTLIN, 'RideDeliveryRuns.kt'),
        join(__dirname, 'support/rideDelivery/RideDeliveryRunsTest.kt'),
        '-nowarn', '-include-runtime', '-d', jar,
      ]);
      const run = spawnSync('java', ['-cp', jar, 'com.fourvelo.ridedelivery.RideDeliveryRunsTestKt'], {
        encoding: 'utf8',
      });
      expect(`${run.stdout}${run.stderr}`.trim()).toBe('ok');
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  },
  180_000,
);
