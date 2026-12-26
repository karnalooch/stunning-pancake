/** Fixes over the internet (#560): only checked by itself, installed on request, never during a ride. */
import { AppState } from 'react-native';

const mockUpdates = {
  isEnabled: true,
  isEmbeddedLaunch: true,
  channel: 'proby' as string | null,
  checkForUpdateAsync: jest.fn(),
  fetchUpdateAsync: jest.fn(),
  reloadAsync: jest.fn(),
};
jest.mock('expo-updates', () => ({
  __esModule: true,
  // Read when used: the module is imported before `mockUpdates` has its value.
  get isEnabled() {
    return mockUpdates.isEnabled;
  },
  get isEmbeddedLaunch() {
    return mockUpdates.isEmbeddedLaunch;
  },
  get channel() {
    return mockUpdates.channel;
  },
  checkForUpdateAsync: () => mockUpdates.checkForUpdateAsync(),
  fetchUpdateAsync: () => mockUpdates.fetchUpdateAsync(),
  reloadAsync: () => mockUpdates.reloadAsync(),
}));
let mockRide: 'active' | 'paused' | 'unknown' | null = null;
jest.mock('../../src/services/GpsSyncManager', () => ({
  getOpenRideState: () => mockRide,
  LOCATION_TASK_NAME: 'TASK',
}));
const mockInit = jest.fn();
jest.mock('../../src/services/gpsEncryptedStorage', () => ({ initializeGpsStorage: () => mockInit() }));
const mockGpsOn = jest.fn();
jest.mock('expo-location', () => ({ hasStartedLocationUpdatesAsync: (task: string) => mockGpsOn(task) }));
let mockPatch: number | undefined;
jest.mock('../../src/services/appBuild', () => ({ getAppBuild: () => ({ patch: mockPatch }) }));

import { asRideAction, isAppRestarting } from '../../src/services/rideActions';
import { rideRequest } from '../../src/services/rideRequests';
import {
  __resetAppUpdateForTests,
  CHECK_GAP_MS,
  CHECK_TIMEOUT_MS,
  checkForFix,
  hideFix,
  installFix,
  reportCrash,
  startAppUpdates,
  REQUEST_WAIT_MS,
  useAppUpdate,
} from '../../src/updates/appUpdate';

const manifest = (patch: unknown = 2, channel: unknown = 'proby') => ({
  id: 'x',
  extra: { expoClient: { extra: { build: { patch, channel } } } },
});
const available = (...args: Parameters<typeof manifest>) => ({ isAvailable: true, manifest: manifest(...args) });
const fetched = (...args: Parameters<typeof manifest>) => ({ isNew: true, manifest: manifest(...args) });
const NOTHING = { isAvailable: false, isRollBackToEmbedded: false };
const ROLLBACK = { isAvailable: false, isRollBackToEmbedded: true };
const state = useAppUpdate.getState;
const run = (ms = 0) => jest.advanceTimersByTimeAsync(ms);
/** A promise that ends when the test says so. */
function held<T>() {
  let done!: (value: T) => void;
  let fail!: (error: Error) => void;
  const promise = new Promise<T>((resolve, reject) => {
    done = resolve;
    fail = reject;
  });
  return { promise, done, fail };
}
/** The app goes on the screen or off it. */
let foreground: (state: string) => void;
/** A request of a ride: rideRequests.test.ts says which ones there are. */
const request = rideRequest();

beforeEach(async () => {
  jest.useFakeTimers({ now: new Date('2026-12-20T12:00:00Z') });
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, cb) => {
    foreground = (state) => {
      (AppState as unknown as { currentState: string }).currentState = state;
      (cb as (state: string) => void)(state);
    };
    return { remove: () => undefined } as never;
  });
  Object.assign(mockUpdates, { isEnabled: true, isEmbeddedLaunch: true, channel: 'proby' });
  mockUpdates.checkForUpdateAsync.mockReset().mockResolvedValue(available());
  mockUpdates.fetchUpdateAsync.mockReset().mockResolvedValue(fetched());
  mockUpdates.reloadAsync.mockReset().mockResolvedValue(undefined);
  mockInit.mockReset().mockResolvedValue({});
  mockGpsOn.mockReset().mockResolvedValue(false);
  mockRide = null;
  request.done();
  (AppState as unknown as { currentState: string }).currentState = 'active';
  mockPatch = undefined;
  __resetAppUpdateForTests();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('checking', () => {
  test('by itself the app only checks: nothing is downloaded and nothing restarts', async () => {
    startAppUpdates();
    await run(24 * 60 * 60_000);
    expect(state()).toMatchObject({ fix: 2, step: 'idle' });
    expect(mockUpdates.fetchUpdateAsync).not.toHaveBeenCalled();
    expect(mockUpdates.reloadAsync).not.toHaveBeenCalled();
  });

  test('a build with updates off does nothing at all', async () => {
    mockUpdates.isEnabled = false;
    startAppUpdates();
    await checkForFix({ asked: true });
    useAppUpdate.setState({ fix: 2 });
    await installFix();
    for (const call of ['checkForUpdateAsync', 'fetchUpdateAsync', 'reloadAsync'] as const) {
      expect(mockUpdates[call]).not.toHaveBeenCalled();
    }
  });

  test.each([
    ['another channel', 2, 'wszyscy', 'proby', undefined],
    ['no channel in the fix', 2, undefined, 'proby', undefined],
    ['no channel in the app', 2, '', '', undefined],
    ['no channel in either', 2, null, null, undefined],
    ['the same number', 2, 'proby', 'proby', 2],
    ['a lower number', 2, 'proby', 'proby', 3],
    ['no number', undefined, 'proby', 'proby', undefined],
    ['a number as text', '9', 'proby', 'proby', undefined],
    ['zero', 0, 'proby', 'proby', undefined],
    ['a fraction', 2.5, 'proby', 'proby', undefined],
    ['a number out of range', 1_000_001, 'proby', 'proby', undefined],
  ])('refused before downloading: %s', async (_name, patch, channel, own, current) => {
    mockUpdates.channel = own as string | null;
    mockPatch = current as number | undefined;
    // The default values of `manifest` must not step in.
    const refused = manifest();
    refused.extra.expoClient.extra.build = { patch, channel };
    mockUpdates.checkForUpdateAsync.mockResolvedValue({ isAvailable: true, manifest: refused });
    await checkForFix();
    expect(state().fix).toBeNull();
    await installFix();
    expect(mockUpdates.fetchUpdateAsync).not.toHaveBeenCalled();
  });

  test.each([undefined, null, {}, { extra: null }, { extra: { expoClient: null } }])('a manifest without data %j is refused', async (bad) => {
    mockUpdates.checkForUpdateAsync.mockResolvedValue({ isAvailable: true, manifest: bad });
    await checkForFix();
    expect(state()).toMatchObject({ fix: null, step: 'idle' });
  });

  test('no network: the app goes on in silence and asks again at the next opening', async () => {
    mockUpdates.checkForUpdateAsync.mockRejectedValue(new Error('offline'));
    startAppUpdates();
    await run();
    expect(state()).toMatchObject({ fix: null, step: 'idle', result: null });
    mockUpdates.checkForUpdateAsync.mockResolvedValue(available());
    foreground('active');
    await run();
    expect(state().fix).toBe(2);
  });

  test('a server that does not answer does not keep the check for ever', async () => {
    mockUpdates.checkForUpdateAsync.mockReturnValue(new Promise(() => undefined));
    void checkForFix({ asked: true });
    await run(CHECK_TIMEOUT_MS);
    expect(state()).toMatchObject({ step: 'idle', result: 'checkFailed' });
  });

  test('opening the app again and again does not ask again and again', async () => {
    startAppUpdates();
    startAppUpdates();
    await run();
    for (let i = 0; i < 5; i += 1) foreground('active');
    await run();
    expect(mockUpdates.checkForUpdateAsync).toHaveBeenCalledTimes(1);
    await run(CHECK_GAP_MS);
    foreground('active');
    await run();
    expect(mockUpdates.checkForUpdateAsync).toHaveBeenCalledTimes(2);
  });

  test.each(['active', 'paused'] as const)('a ride that is %s: not even checked', async (ride) => {
    mockRide = ride;
    startAppUpdates();
    await run();
    expect(mockUpdates.checkForUpdateAsync).not.toHaveBeenCalled();
    expect(state().rideOpen).toBe(true);
  });

  test.each(['active', 'paused'] as const)('opened with a ride that is %s, the store not open yet: not asked', async (ride) => {
    const store = held<object>();
    mockRide = 'unknown';
    mockInit.mockReturnValue(store.promise);
    startAppUpdates();
    foreground('active');
    await run(1_000);
    expect(mockUpdates.checkForUpdateAsync).not.toHaveBeenCalled();
    mockRide = ride;
    store.done({});
    await run(60_000);
    expect(mockUpdates.checkForUpdateAsync).not.toHaveBeenCalled();
    expect(state().rideOpen).toBe(true);
  });

  test('started in the background, for a ride to send or a position: asked once, when the app is opened', async () => {
    foreground = () => undefined;
    (AppState as unknown as { currentState: string }).currentState = 'background';
    startAppUpdates();
    await run(24 * 60 * 60_000);
    expect(mockUpdates.checkForUpdateAsync).not.toHaveBeenCalled();
    foreground('active');
    await run();
    expect(state().fix).toBe(2);
    foreground('background');
    foreground('active');
    await run(60_000);
    expect(mockUpdates.checkForUpdateAsync).toHaveBeenCalledTimes(1);
  });

  test('on the screen while the start is still being prepared: one question', async () => {
    const store = held<object>();
    mockInit.mockReturnValue(store.promise);
    (AppState as unknown as { currentState: string }).currentState = 'background';
    startAppUpdates();
    foreground('active');
    foreground('active');
    store.done({});
    await run(60_000);
    expect(mockUpdates.checkForUpdateAsync).toHaveBeenCalledTimes(1);
  });

  test('the screens fail in the background: the next opening asks, however soon', async () => {
    startAppUpdates();
    await run();
    foreground('background');
    reportCrash();
    await run();
    expect(mockUpdates.checkForUpdateAsync).toHaveBeenCalledTimes(1);
    foreground('active');
    await run();
    expect(mockUpdates.checkForUpdateAsync).toHaveBeenCalledTimes(2);
  });

  test('"Later" holds for this fix, not for the next one', async () => {
    await checkForFix();
    hideFix();
    await checkForFix();
    expect(state().hidden).toBe(true);
    mockUpdates.checkForUpdateAsync.mockResolvedValue(available(3));
    await checkForFix();
    expect(state()).toMatchObject({ fix: 3, hidden: false });
  });

  test('a signed return to the code from the APK counts only when a fix is running', async () => {
    mockUpdates.checkForUpdateAsync.mockResolvedValue(ROLLBACK);
    await checkForFix();
    expect(state().fix).toBeNull();
    mockUpdates.isEmbeddedLaunch = false;
    mockUpdates.fetchUpdateAsync.mockResolvedValue({ isNew: false, isRollBackToEmbedded: true });
    await checkForFix();
    expect(state().fix).toBe('apk');
    void installFix();
    await run();
    expect(mockUpdates.reloadAsync).toHaveBeenCalledTimes(1);
  });
});

describe('"Install now"', () => {
  beforeEach(() => checkForFix());

  test('downloads and restarts in one go, also when pressed twice', async () => {
    void installFix();
    void installFix();
    await run();
    expect(mockUpdates.fetchUpdateAsync).toHaveBeenCalledTimes(1);
    expect(mockUpdates.reloadAsync).toHaveBeenCalledTimes(1);
    expect(state().step).toBe('restarting');
  });

  test.each(['active', 'paused'] as const)('a ride that is %s: neither downloaded nor restarted', async (ride) => {
    mockRide = ride;
    void installFix();
    await run();
    expect(mockUpdates.fetchUpdateAsync).not.toHaveBeenCalled();
    expect(mockUpdates.reloadAsync).not.toHaveBeenCalled();
    expect(state()).toMatchObject({ step: 'idle', result: 'afterRide', fix: 2, rideOpen: true });
  });

  test('STOP still going on: the store says there is no ride, yet nothing happens', async () => {
    const stop = held<void>();
    const stopping = asRideAction(() => stop.promise);
    void installFix();
    await run();
    expect(mockUpdates.fetchUpdateAsync).not.toHaveBeenCalled();
    stop.done();
    await stopping;
    void installFix();
    await run();
    expect(mockUpdates.reloadAsync).toHaveBeenCalledTimes(1);
  });

  test.each([
    ['START is still asking the server', null, false],
    ['the ride is on', 'active', true],
    ['the ride is paused', 'paused', true],
  ] as const)('a ride begun during the download, %s: no restart', async (_name, ride, ended) => {
    const file = held<ReturnType<typeof fetched>>();
    mockUpdates.fetchUpdateAsync.mockReturnValue(file.promise);
    void installFix();
    await run();
    const start = held<string>();
    // START is not held back: it runs at once.
    const started = asRideAction(() => start.promise);
    if (ended) {
      mockRide = ride;
      start.done('ride');
      await expect(started).resolves.toBe('ride');
    }
    file.done(fetched());
    await run(60_000);
    expect(mockUpdates.reloadAsync).not.toHaveBeenCalled();
    expect(state()).toMatchObject({ step: 'idle', fix: 2, rideOpen: true });

    // After the ride the fix waits only for a press, without another download.
    start.done('ride');
    await started;
    await asRideAction(async () => {
      mockRide = null;
    });
    await run(60_000);
    expect(mockUpdates.reloadAsync).not.toHaveBeenCalled();
    void installFix();
    await run();
    expect(mockUpdates.reloadAsync).toHaveBeenCalledTimes(1);
    expect(mockUpdates.fetchUpdateAsync).toHaveBeenCalledTimes(1);
  });

  test('a ride begun and ended during the download: its summary is not swept away', async () => {
    const file = held<ReturnType<typeof fetched>>();
    mockUpdates.fetchUpdateAsync.mockReturnValue(file.promise);
    void installFix();
    await run();
    await asRideAction(async () => undefined);
    await asRideAction(async () => undefined);
    file.done(fetched());
    await run(60_000);
    expect(mockUpdates.reloadAsync).not.toHaveBeenCalled();
    expect(state()).toMatchObject({ step: 'idle', result: null, fix: 2 });
  });

  test('a restart that takes very long: START stays refused, as the restart can still come', async () => {
    mockUpdates.reloadAsync.mockReturnValue(new Promise(() => undefined));
    void installFix();
    await run(60 * 60_000);
    expect([state().step, isAppRestarting()]).toEqual(['restarting', true]);
  });

  test('while it only downloads START is not refused', async () => {
    mockUpdates.fetchUpdateAsync.mockReturnValue(new Promise(() => undefined));
    void installFix();
    await run(1_000);
    expect([state().step, isAppRestarting()]).toEqual(['downloading', false]);
  });

  test('a request of a ride on its way: the restart waits for its end', async () => {
    request.begin();
    void installFix();
    await run(5_000);
    expect(mockUpdates.fetchUpdateAsync).toHaveBeenCalledTimes(1);
    expect(mockUpdates.reloadAsync).not.toHaveBeenCalled();
    request.done();
    await run(250);
    expect(mockUpdates.reloadAsync).toHaveBeenCalledTimes(1);
  });

  test('a request that never ends does not lock the fix out', async () => {
    request.begin();
    void installFix();
    await run(REQUEST_WAIT_MS - 1_000);
    expect(mockUpdates.reloadAsync).not.toHaveBeenCalled();
    await run(1_500);
    expect(mockUpdates.reloadAsync).toHaveBeenCalledTimes(1);
  });

  test('the clock of the phone set back while waiting does not make the wait longer', async () => {
    request.begin();
    void installFix();
    await run(5_000);
    jest.setSystemTime(Date.now() - 60 * 60_000);
    await run(REQUEST_WAIT_MS - 6_000);
    expect(mockUpdates.reloadAsync).not.toHaveBeenCalled();
    await run(1_500);
    expect(mockUpdates.reloadAsync).toHaveBeenCalledTimes(1);
  });

  test('a ride begun while waiting for the request: no restart', async () => {
    request.begin();
    void installFix();
    await run(2_000);
    const start = held<void>();
    const started = asRideAction(() => start.promise);
    request.done();
    await run(60_000);
    expect(mockUpdates.reloadAsync).not.toHaveBeenCalled();
    expect(state().result).toBe('afterRide');
    start.done();
    await started;
  });

  test('an interrupted download: says so, and the next press downloads again', async () => {
    mockUpdates.fetchUpdateAsync.mockRejectedValueOnce(new Error('connection reset'));
    void installFix();
    await run();
    expect(state()).toMatchObject({ step: 'idle', result: 'installFailed', fix: 2 });
    expect(mockUpdates.reloadAsync).not.toHaveBeenCalled();
    void installFix();
    await run();
    expect(mockUpdates.fetchUpdateAsync).toHaveBeenCalledTimes(2);
    expect(mockUpdates.reloadAsync).toHaveBeenCalledTimes(1);
  });

  test.each([
    ['another channel', fetched(3, 'wszyscy')],
    ['a lower number', fetched(0)],
    ['nothing', { isNew: false }],
  ])('the server gives something else than at the check, %s: no restart', async (_name, answer) => {
    mockUpdates.fetchUpdateAsync.mockResolvedValue(answer);
    void installFix();
    await run(60_000);
    expect(mockUpdates.reloadAsync).not.toHaveBeenCalled();
    expect(state()).toMatchObject({ step: 'idle', fix: null });
  });

  test.each([
    ['refused', () => Promise.reject(new Error('x'))],
    ['promised, but not done', () => Promise.resolve()],
  ])('a restart that was %s does not leave the app blocked', async (_name, reload) => {
    const during: boolean[] = [];
    mockUpdates.reloadAsync.mockImplementation(() => {
      during.push(isAppRestarting());
      return reload();
    });
    void installFix();
    await run(60_000);
    expect(state()).toMatchObject({ step: 'idle', result: 'installFailed', fix: 2 });
    // START was refused only while the restart was going on.
    expect([...during, isAppRestarting()]).toEqual([true, false]);
  });

  test.each([
    ['GPS works: something may be recorded', async () => true, 0],
    ['GPS is off: nothing is recorded', async () => false, 1],
    ['nobody knows', async () => Promise.reject(new Error('x')), 0],
  ])('the ride store cannot be read, %s', async (_name, gps, restarts) => {
    mockRide = 'unknown';
    mockGpsOn.mockImplementation(gps);
    void installFix();
    await run(1_000);
    expect(mockUpdates.reloadAsync).toHaveBeenCalledTimes(restarts);
  });
});

test('a crash of the screens brings the fix back on the screen and asks for a newer one', async () => {
  await checkForFix();
  hideFix();
  mockUpdates.checkForUpdateAsync.mockResolvedValue(available(3));
  reportCrash();
  expect(state()).toMatchObject({ crashed: true, hidden: false });
  await run();
  expect(state().fix).toBe(3);
});

test('the screens fail before the store is open: asks once the ride state is known', async () => {
  const store = held<object>();
  mockInit.mockReturnValue(store.promise);
  mockRide = 'unknown';
  reportCrash();
  await run();
  expect(mockUpdates.checkForUpdateAsync).not.toHaveBeenCalled();
  mockRide = null;
  store.done({});
  await run();
  expect(mockUpdates.checkForUpdateAsync).toHaveBeenCalledTimes(1);
});

test('asked for a fix when there is none: says so', async () => {
  mockUpdates.checkForUpdateAsync.mockResolvedValue(NOTHING);
  await checkForFix({ asked: true });
  expect(state().result).toBe('upToDate');
});
