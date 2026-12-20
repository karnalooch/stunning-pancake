/** The way to a fix stands next to the app: it works when the screens do not (#560). */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { AccessibilityInfo, Text } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

const mockUpdates = {
  isEnabled: true,
  isEmbeddedLaunch: true,
  channel: 'proby',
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
let mockRide: string | null = null;
const mockEndRide = jest.fn();
jest.mock('../../src/services/GpsSyncManager', () => ({
  getOpenRideState: () => mockRide,
  endOpenRideOnPhone: () => mockEndRide(),
  LOCATION_TASK_NAME: 'TASK',
}));
jest.mock('../../src/services/HapticService', () => ({ HapticService: { trigger: () => undefined } }));
jest.mock('../../src/services/gpsEncryptedStorage', () => ({ initializeGpsStorage: async () => ({}) }));
jest.mock('../../src/services/gpsSyncUpload', () => ({ isGpsUploadInFlight: () => false }));
jest.mock('expo-location', () => ({ hasStartedLocationUpdatesAsync: async () => false }));
let mockCrashScreenFails = false;
jest.mock('../../src/presentation/entry/CrashScreen', () => {
  const actual = jest.requireActual('../../src/presentation/entry/CrashScreen');
  return {
    CrashScreen: (props: object) => {
      if (mockCrashScreenFails) throw new Error('crash screen');
      return <actual.CrashScreen {...props} />;
    },
  };
});

import { ErrorBoundary } from '../../src/bootstrap/ErrorBoundary';
import { HOLD_HINT_MS } from '../../src/components/ride/useHoldToEnd';
import { useI18n } from '../../src/i18n/useI18n';
import { asRideAction } from '../../src/services/rideActions';
import { __resetAppUpdateForTests, startAppUpdates } from '../../src/updates/appUpdate';
import { withAppUpdates } from '../../src/updates/withAppUpdates';

let tree: TestRenderer.ReactTestRenderer;
const FIX = { extra: { expoClient: { extra: { build: { patch: 2, channel: 'proby' } } } } };
const settle = () =>
  act(async () => {
    for (let i = 0; i < 10; i += 1) await new Promise((resolve) => setImmediate(resolve));
  });
const open = async (App: React.ComponentType) => {
  const Root = withAppUpdates(App);
  startAppUpdates();
  await act(async () => {
    tree = TestRenderer.create(<Root />);
  });
  await settle();
};
const find = (testID: string) => tree.root.findAllByProps({ testID })[0];
const text = () => tree.root.findAllByType('Text' as never).map((n) => n.props.children).flat(3).join('|');
const press = async (testID: string) => {
  await act(async () => void find(testID)!.props.onPress());
  await settle();
};
const Broken = () => {
  throw new Error('broken by a fix');
};
const Screens = () => <Text>ekran</Text>;

beforeEach(() => {
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  mockUpdates.isEnabled = true;
  mockUpdates.checkForUpdateAsync.mockReset().mockResolvedValue({ isAvailable: true, manifest: FIX });
  mockUpdates.fetchUpdateAsync.mockReset().mockResolvedValue({ isNew: true, manifest: FIX });
  mockUpdates.reloadAsync.mockReset().mockReturnValue(new Promise(() => undefined));
  mockRide = null;
  mockEndRide.mockReset().mockImplementation(async () => {
    mockRide = null;
  });
  mockCrashScreenFails = false;
  __resetAppUpdateForTests();
  useI18n.getState().setLocale('pl');
});
afterEach(async () => {
  await act(async () => tree.unmount());
  jest.restoreAllMocks();
});

test('above any screen, e.g. the sign-in: the screen stays, the fix can be installed', async () => {
  await open(Screens);
  expect(text()).toBe('Jest poprawka aplikacji.|Zainstaluj teraz|Później|ekran');
  const button = tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'app-update-install')[0]!;
  expect(button.props).toMatchObject({
    accessibilityRole: 'button',
    accessibilityLabel: 'Zainstaluj teraz',
    accessibilityHint: 'Aplikacja uruchomi się ponownie.',
  });
  await press('app-update-install');
  expect(mockUpdates.reloadAsync).toHaveBeenCalledTimes(1);
  expect(find('app-restarting')).toBeDefined();
  // On the cover, and only there.
  expect(text()).toBe('ekran|Uruchamiam aplikację ponownie…');
});

test('under the restart screen a screen reader finds nothing; after a failed restart the screens are back', async () => {
  let fail!: (error: Error) => void;
  mockUpdates.reloadAsync.mockReturnValue(new Promise((_, reject) => (fail = reject)));
  const reachable = () =>
    tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'app-screens')[0]!.props.importantForAccessibility;
  await open(Screens);
  expect(reachable()).toBe('auto');
  await press('app-update-install');
  expect(find('app-restarting')).toBeDefined();
  expect(reachable()).toBe('no-hide-descendants');
  await act(async () => fail(new Error('x')));
  await settle();
  expect(find('app-restarting')).toBeUndefined();
  expect(reachable()).toBe('auto');
});

test('"Later" takes it away; without a fix there is nothing', async () => {
  await open(Screens);
  await press('app-update-later');
  expect(text()).toBe('ekran');
  expect(mockUpdates.fetchUpdateAsync).not.toHaveBeenCalled();
});

test('while it downloads the screens stay in use', async () => {
  mockUpdates.fetchUpdateAsync.mockReturnValue(new Promise(() => undefined));
  await open(Screens);
  await press('app-update-install');
  expect(text()).toBe('Pobieram poprawkę. Możesz dalej używać aplikacji.|ekran');
  // START: nothing of it stays on the ride screen.
  let end!: () => void;
  const start = new Promise<void>((resolve) => {
    end = resolve;
  });
  let started!: Promise<void>;
  await act(async () => {
    started = asRideAction(() => start);
  });
  expect(text()).toBe('ekran');
  await act(async () => {
    end();
    await started;
  });
});

test.each([
  ['the main screen crashes at the start', () => <ErrorBoundary><Broken /></ErrorBoundary>, false, 'crash-screen'],
  ['the crash screen crashes too', () => <ErrorBoundary><Broken /></ErrorBoundary>, true, 'app-last-resort'],
  ['there is not even a crash screen', Broken, false, 'app-last-resort'],
])('%s: a fix can still be installed', async (_name, App, crashScreenFails, shown) => {
  mockCrashScreenFails = crashScreenFails;
  await open(App);
  expect(find(shown)).toBeDefined();
  await press('app-update-install');
  expect(mockUpdates.reloadAsync).toHaveBeenCalledTimes(1);
});

test('crashed without a network: the rider can ask again', async () => {
  mockUpdates.checkForUpdateAsync.mockRejectedValue(new Error('offline'));
  await open(() => <ErrorBoundary><Broken /></ErrorBoundary>);
  await press('app-update-check');
  expect(text()).toContain('Nie udało się sprawdzić');
  mockUpdates.checkForUpdateAsync.mockResolvedValue({ isAvailable: true, manifest: FIX });
  await press('app-update-check');
  expect(find('app-update-install')).toBeDefined();
});

test('crashed during a ride: says that the fix comes after it, offers nothing to press', async () => {
  mockRide = 'active';
  await open(() => <ErrorBoundary><Broken /></ErrorBoundary>);
  expect(text()).toContain('Poprawkę zainstalujesz po zakończeniu jazdy.');
  expect(find('app-update-install')).toBeUndefined();
});

test('updates off: a crash looks as before', async () => {
  mockUpdates.isEnabled = false;
  await open(() => <ErrorBoundary><Broken /></ErrorBoundary>);
  expect(find('crash-screen')).toBeDefined();
  expect(find('app-update-bar')).toBeUndefined();
});

describe('"End and save the ride" after a crash', () => {
  const Crashed = () => <ErrorBoundary><Broken /></ErrorBoundary>;
  const button = () => find('crash-end-ride-button');
  const tick = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
  const hold = async (ms: number) => {
    await act(async () => button()!.props.onPressIn());
    await tick(ms);
    if (button()) await act(async () => button()!.props.onPressOut());
    await settle();
  };
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
    jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  test.each([
    ['no ride', null, Crashed],
    ['nobody knows about a ride', 'unknown', Crashed],
    ['a ride, but the screens work', 'active', Screens],
  ])('%s: no button', async (_name, ride, App) => {
    mockRide = ride;
    await open(App);
    expect(find('crash-end-ride')).toBeUndefined();
  });

  test.each(['active', 'paused'])('%s ride: held like the usual End, then the fix can be installed', async (ride) => {
    mockRide = ride;
    await open(Crashed);
    expect(find('app-update-install')).toBeUndefined();
    await hold(899);
    expect(mockEndRide).not.toHaveBeenCalled();
    await hold(900);
    expect(mockEndRide).toHaveBeenCalledTimes(1);
    expect(button()).toBeUndefined();
    expect(text()).toContain('Jazda zakończona i zapisana w telefonie. Zostanie wysłana później.');
    await press('app-update-install');
    expect(mockUpdates.reloadAsync).toHaveBeenCalledTimes(1);
  });

  test('says nothing about the ride or the account', async () => {
    mockRide = 'paused';
    await open(Crashed);
    expect(text().split('|').slice(0, 3)).toEqual([
      'Poprawkę zainstalujesz po zakończeniu jazdy.',
      'Zakończ i zapisz jazdę',
      'Przytrzymaj, aby zakończyć jazdę',
    ]);
  });

  test('pressed again while the ride is being ended: ended once, no restart meanwhile', async () => {
    mockRide = 'active';
    let done!: () => void;
    mockEndRide.mockReturnValue(
      new Promise<void>((resolve) => {
        done = resolve;
      }),
    );
    await open(Crashed);
    await hold(900);
    expect(button()!.props).toMatchObject({ disabled: true, accessibilityState: { disabled: true, busy: true } });
    await act(async () => button()!.props.onAccessibilityAction({ nativeEvent: { actionName: 'endRide' } }));
    expect(mockEndRide).toHaveBeenCalledTimes(1);
    mockRide = null;
    expect(find('app-update-install')).toBeUndefined();
    await act(async () => done());
    await settle();
    expect(find('app-update-install')).toBeDefined();
  });

  test('not saved: says so, the ride can be ended again', async () => {
    mockRide = 'active';
    mockEndRide.mockRejectedValueOnce(new Error('storage'));
    await open(Crashed);
    await hold(900);
    expect(text()).toContain('Nie udało się zakończyć jazdy. Spróbuj ponownie.');
    expect(find('app-update-install')).toBeUndefined();
    // Let go too early: what to do, as on the ride screen. Then the error is back.
    await hold(500);
    expect(text()).toContain('Przytrzymaj, aby zakończyć jazdę');
    expect(text()).not.toContain('Nie udało się zakończyć');
    await tick(HOLD_HINT_MS);
    expect(text()).toContain('Nie udało się zakończyć jazdy. Spróbuj ponownie.');
    await hold(900);
    expect(mockEndRide).toHaveBeenCalledTimes(2);
    expect(find('crash-end-ride-ended')).toBeDefined();
  });

  test.each([
    ['a double tap', () => button()!.props.onPress()],
    ['the action of the button', () => button()!.props.onAccessibilityAction({ nativeEvent: { actionName: 'endRide' } })],
  ])('with a screen reader %s is enough', async (_name, activate) => {
    jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true);
    mockRide = 'active';
    await open(Crashed);
    expect(button()!.props).toMatchObject({
      accessibilityLabel: 'Zakończ i zapisz jazdę',
      accessibilityHint: 'Stuknij dwukrotnie, aby zakończyć jazdę.',
      accessibilityActions: [{ name: 'endRide', label: 'Zakończ i zapisz jazdę' }],
    });
    await act(async () => activate());
    await settle();
    expect(mockEndRide).toHaveBeenCalledTimes(1);
  });

  test.each([
    ['updates off in the build', false, false],
    ['the crash screen fails too', true, true],
  ])('%s: the ride can still be ended', async (_name, updatesOn, crashScreenFails) => {
    mockUpdates.isEnabled = updatesOn;
    mockCrashScreenFails = crashScreenFails;
    mockRide = 'active';
    await open(Crashed);
    await hold(900);
    expect(mockEndRide).toHaveBeenCalledTimes(1);
    expect(find('crash-end-ride-ended')).toBeDefined();
  });
});

describe('wiring', () => {
  const root = path.resolve(__dirname, '../..');
  const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf8');

  test('index.ts starts it and puts it around the app', () => {
    expect(read('index.ts')).toMatch(/startAppUpdates\(\);[\s\S]+registerRootComponent\(withAppUpdates\(App\)\);/);
  });

  test('only the update module talks to the library, so nothing else can download or restart', () => {
    const files = fs
      .readdirSync(path.join(root, 'src'), { recursive: true })
      .map((file) => `src/${String(file).replace(/\\/g, '/')}`)
      .filter((file) => /\.tsx?$/.test(file));
    expect([...files, 'App.tsx', 'index.ts'].filter((file) => read(file).includes("'expo-updates'")).sort()).toEqual([
      'src/updates/acceptedPatch.ts',
      'src/updates/appUpdate.ts',
    ]);
  });
});
