/* eslint-env jest */
/**
 * The other stores of the phone under a patch over the internet and after its withdrawal
 * (#560): the GPS store itself, the sign-in, reports that wait and the settings. One version
 * writes, the other one has to read it. The rides are in rideStoreCompat.test.ts.
 *
 * Both versions are real; only the native stores and the network are fakes.
 */
import { released } from '../../released-code.json';
import { releasedSource } from './support/releasedCode';

type Use = <T>(path: string) => T;
const PRESENT = `${__dirname}/../../src`;

/** What outlives the process: the files and the keystore. */
let files = new Map<string, { key?: string; data: Map<string, string> }>();
let keystore = new Map<string, string>();
let random = 0;
let posted: { report_id: string }[] = [];
let answer: (body: { report_id: string }) => unknown;

/** Like MMKV: what was written with another key cannot be read and is gone. */
function createMMKV({ id = 'mmkv.default', encryptionKey }: { id?: string; encryptionKey?: string } = {}) {
  let file = files.get(id);
  if (!file || file.key !== encryptionKey) files.set(id, (file = { key: encryptionKey, data: new Map() }));
  const { data } = file;
  return {
    getString: (key: string) => data.get(key),
    set: (key: string, value: string) => void data.set(key, value),
    remove: (key: string) => data.delete(key),
    clearAll: () => data.clear(),
    getAllKeys: () => [...data.keys()],
    contains: (key: string) => data.has(key),
  };
}

/** The process ends, and the app starts with the given code. */
function launch(source: string): Use {
  jest.resetModules();
  jest.doMock('react-native-mmkv', () => ({
    createMMKV,
    existsMMKV: (id: string) => files.has(id),
    deleteMMKV: (id: string) => files.delete(id),
  }));
  jest.doMock('expo-secure-store', () => ({
    AFTER_FIRST_UNLOCK: 1,
    isAvailableAsync: async () => true,
    getItemAsync: async (key: string) => keystore.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => void keystore.set(key, value),
    deleteItemAsync: async (key: string) => void keystore.delete(key),
  }));
  jest.doMock('expo-crypto', () => ({
    randomUUID: () => `report-${(random += 1)}`,
    getRandomBytesAsync: async (size: number) => new Uint8Array(size).fill((random += 1)),
  }));
  jest.doMock('@react-native-community/netinfo', () => ({
    __esModule: true,
    default: { addEventListener: () => () => undefined },
  }));
  const fakes: Record<string, () => unknown> = {
    'services/GpsSyncManager': () => ({ isRideTrackingActive: () => false }),
    'services/FirebaseService': () => ({ firebaseCapture: () => undefined }),
    'services/api': () => ({ NoticeService: { getActive: async () => NOTICES } }),
    'services/apiClient': () => ({
      api: {
        post: async (_path: string, body: { report_id: string }) => {
          posted.push(body);
          return answer(body);
        },
      },
    }),
    'services/BrandingService': () => ({ BrandingService: { getCurrent: () => null } }),
    'theme/unistyles': () => ({ StyleSheet: { create: (x: unknown) => x }, UnistylesRuntime: { setTheme: () => undefined } }),
  };
  for (const [name, fake] of Object.entries(fakes)) jest.doMock(`${source}/${name}`, fake);
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { AppState } = require('react-native');
  jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: () => undefined } as never);
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return (path) => require(`${source}/${path}`);
}

const NOTICES = [1, 2].map((id) => ({ id, title: `n${id}`, message: '', severity: 'info', starts_at: null, ends_at: null }));

const gpsStore = async (fromVersion: Use) => fromVersion<typeof import('../../src/services/gpsEncryptedStorage')>('services/gpsEncryptedStorage').initializeGpsStorage();
const tokens = (fromVersion: Use) => fromVersion<typeof import('../../src/services/authTokenStorage')>('services/authTokenStorage').authTokenStorage;
const login = async (fromVersion: Use) => [await tokens(fromVersion).getAccessToken(), await tokens(fromVersion).getRefreshToken(), await tokens(fromVersion).getAccountId()];
/** The account is known to the code only after it is signed in again. */
const signIn = (fromVersion: Use) => fromVersion<typeof import('../../src/services/gpsOwner')>('services/gpsOwner').setActiveGpsOwner(1);
const reports = (fromVersion: Use) => fromVersion<typeof import('../../src/services/feedbackQueue')>('services/feedbackQueue');
const draftOf = (fromVersion: Use) => fromVersion<typeof import('../../src/services/feedbackDraft')>('services/feedbackDraft').openFeedbackDraft(1);

/** Draws the theme and the notices; what a screen would get from them. */
async function draw(fromVersion: Use) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const React = require('react') as typeof import('react');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { act, create } = require('react-test-renderer') as typeof import('react-test-renderer');
  const { ThemeProvider, useThemeContext } = fromVersion<typeof import('../../src/theme/ThemeProvider')>('theme/ThemeProvider');
  const { usePlatformNotices } = fromVersion<typeof import('../../src/hooks/usePlatformNotices')>('hooks/usePlatformNotices');
  const { useI18n } = fromVersion<typeof import('../../src/i18n/useI18n')>('i18n/useI18n');
  const got = {} as { theme: ReturnType<typeof useThemeContext>; notices: ReturnType<typeof usePlatformNotices> };
  function Screen() {
    got.theme = useThemeContext();
    got.notices = usePlatformNotices();
    return null;
  }
  let tree!: import('react-test-renderer').ReactTestRenderer;
  await act(async () => {
    tree = create(<ThemeProvider><Screen /></ThemeProvider>);
  });
  const now = () => ({
    locale: useI18n.getState().locale,
    start: typeof useI18n.getState().t.startAlpine,
    theme: got.theme.themeMode,
    notice: got.notices.notice?.id,
  });
  return {
    now,
    change: () => act(async () => {
      useI18n.getState().setLocale('en');
      got.theme.setThemeMode('grandPrixNight');
      got.notices.dismiss(1);
    }),
    close: () => act(() => tree.unmount()),
    React,
  };
}

beforeEach(() => {
  files = new Map();
  keystore = new Map();
  random = 0;
  posted = [];
  answer = (body) => ({ data: { status: 'received', report_id: body.report_id } });
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => jest.restoreAllMocks());

const present = { name: 'present', source: PRESENT };

describe.each(released)('$name and the present code', ({ name, commit }) => {
  const before = { name, source: releasedSource(commit) };

  describe.each([
    ['a patch', before, present],
    ['a withdrawn patch', present, before],
  ])('%s', (_what, first, second) => {
    test('the GPS store opens with what is in it', async () => {
      const left = (await gpsStore(launch(first.source)))!;
      left.set('gps_buffer', '[{"seq":1}]');
      const found = await gpsStore(launch(second.source));
      expect(found?.getString('gps_buffer')).toBe('[{"seq":1}]');
    });

    test('the GPS store without its key is not replaced by an empty one', async () => {
      (await gpsStore(launch(first.source)))!.set('gps_buffer', '[{"seq":1}]');
      keystore.clear();
      expect(await gpsStore(launch(second.source))).toBeNull();
      expect([...files.values()].some(({ data }) => data.get('gps_buffer') === '[{"seq":1}]')).toBe(true);
    });

    test('the rider stays signed in, also after the tokens are renewed, and signs out for good', async () => {
      let fromVersion = launch(first.source);
      await tokens(fromVersion).setTokens('access-1', 'refresh-1');
      await tokens(fromVersion).setAccountId(7);
      fromVersion = launch(second.source);
      expect(await login(fromVersion)).toEqual(['access-1', 'refresh-1', 7]);
      await tokens(fromVersion).replaceTokens('access-2', 'refresh-2');
      fromVersion = launch(first.source);
      expect(await login(fromVersion)).toEqual(['access-2', 'refresh-2', 7]);
      await tokens(launch(second.source)).clearTokens();
      expect(await login(launch(first.source))).toEqual([null, null, null]);
      expect([...keystore]).toEqual([]);
    });

    test('reports that wait are sent as they were written; refused ones and the draft stay', async () => {
      let fromVersion = launch(first.source);
      signIn(fromVersion);
      const report = { category: 'BUG', message: 'Mapa znika', screen: 'ride_summary', diagnostics: { pending_points: 3 } } as const;
      const refused = await reports(fromVersion).saveFeedback({ ...report, message: 'x' }, 1);
      const { NetworkAppError } = fromVersion<typeof import('../../src/services/appError')>('services/appError');
      answer = () => {
        throw new NetworkAppError('x', { status: 400 });
      };
      const stop = reports(fromVersion).startFeedbackDelivery();
      while ((await reports(fromVersion).getFeedbackReports())[0]!.state !== 'refused') await new Promise(setImmediate);
      stop();
      const waiting = await reports(fromVersion).saveFeedback(report, 1);
      const written = { category: 'FEATURE', message: 'Pomysł', withDiagnostics: false, corrected: null } as const;
      const keeper = await draftOf(fromVersion);
      keeper.update(written);
      keeper.flush();

      fromVersion = launch(second.source);
      signIn(fromVersion);
      expect((await reports(fromVersion).getFeedbackReports()).map(({ id, state, message }) => [{ id }, state, message])).toEqual([
        [refused, 'refused', 'x'],
        [waiting, 'waiting', 'Mapa znika'],
      ]);
      expect((await draftOf(fromVersion)).initial).toMatchObject(written);
      posted = [];
      answer = (body) => ({ data: { status: 'received', report_id: body.report_id } });
      const end = reports(fromVersion).startFeedbackDelivery();
      while ((await reports(fromVersion).getFeedbackReports()).length > 1) await new Promise(setImmediate);
      end();
      const { id: report_id } = waiting as { id: string };
      expect(posted).toEqual([{ report_id, ...report }]);
    });

    test('the language, the look and closed notices stay', async () => {
      let screen = await draw(launch(first.source));
      expect(screen.now()).toEqual({ locale: 'pl', start: 'object', theme: 'grandPrix', notice: 1 });
      await screen.change();
      screen.close();
      screen = await draw(launch(second.source));
      expect(screen.now()).toEqual({ locale: 'en', start: 'object', theme: 'grandPrixNight', notice: 2 });
      screen.close();
    });
  });

  // The older version does not know the grid of the ride screen (#719) and must not lose it.
  test('the layout of the ride screen: the default one after a patch, the saved one after its withdrawal and return', async () => {
    const grid = () => {
      const fromVersion = launch(PRESENT);
      signIn(fromVersion);
      const layouts = fromVersion<typeof import('../../src/ride/screenLayout')>('ride/screenLayout');
      const { GRID_FAILED_STORAGE_KEY } = fromVersion<typeof import('../../src/ride/rideGrid')>('ride/rideGrid');
      const phone = fromVersion<typeof import('../../src/bootstrap/storage')>('bootstrap/storage').getAppStorage();
      const { accountStorage } = fromVersion<typeof import('../../src/services/accountKeys')>('services/accountKeys');
      return { ...layouts, phone, store: accountStorage(phone, 1), GRID_FAILED_STORAGE_KEY };
    };
    let screen = await draw(launch(before.source));
    screen.close();
    let now = grid();
    const first = now.loadScreenLayout(now.store);
    expect(first).toEqual(now.createDefaultScreenLayout());
    const own = now.removeScreen(now.resizeField(first, 0, 1, 'wide'), 1, true);
    now.saveScreenLayout(now.store, own);
    now.rememberPreviousLayout(now.store, { rideId: '601', layout: first });
    now.phone.set(now.GRID_FAILED_STORAGE_KEY, '601');

    screen = await draw(launch(before.source));
    expect(screen.now()).toEqual({ locale: 'pl', start: 'object', theme: 'grandPrix', notice: 1 });
    await screen.change();
    screen.close();

    now = grid();
    expect(now.loadScreenLayout(now.store)).toEqual(own);
    expect(now.loadPreviousLayout(now.store)).toEqual({ rideId: '601', layout: first });
    expect(now.phone.getString(now.GRID_FAILED_STORAGE_KEY)).toBe('601');
    screen = await draw(launch(PRESENT));
    expect(screen.now()).toMatchObject({ locale: 'en', theme: 'grandPrixNight' });
    screen.close();
  });

  // The older version has no switch and shows every map; it must not touch the choice (#719).
  test('the switch of the maps: off after a patch, the choice kept after its withdrawal and return', async () => {
    const maps = () => launch(PRESENT)<typeof import('../../src/map/mapsSwitch')>('map/mapsSwitch');
    const old = async () => {
      const screen = await draw(launch(before.source));
      expect(screen.now()).toMatchObject({ start: 'object', theme: expect.stringMatching(/^grandPrix/) });
      await screen.change();
      screen.close();
    };
    await old();
    for (const on of [true, false]) {
      const now = maps();
      expect(now.useMapsSwitch.getState().on).toBe(!on);
      now.setMapsOn(on);
      await old();
      expect(maps().useMapsSwitch.getState().on).toBe(on);
    }
    const screen = await draw(launch(PRESENT));
    expect(screen.now()).toMatchObject({ locale: 'en', theme: 'grandPrixNight' });
    screen.close();
  });

  // The older version has no "Simple ride screen" and must not touch the choice (#719).
  test('the simple ride screen: off after a patch, the choice kept after its withdrawal and return', async () => {
    const simple = () => launch(PRESENT)<typeof import('../../src/ride/simpleRide')>('ride/simpleRide');
    const old = async () => {
      const screen = await draw(launch(before.source));
      await screen.change();
      screen.close();
    };
    await old();
    for (const on of [true, false]) {
      const now = simple();
      expect(now.useSimpleRide.getState().on).toBe(!on);
      now.setSimpleRide(on);
      await old();
      expect(simple().useSimpleRide.getState().on).toBe(on);
    }
  });

  // The older version has no "keep the screen on with the map" and must not touch the choice (#719).
  test('the screen with the map: on after a patch, the choice kept after its withdrawal and return', async () => {
    const choice = () => launch(PRESENT)<typeof import('../../src/map/keepScreenOn')>('map/keepScreenOn');
    const old = async () => {
      const screen = await draw(launch(before.source));
      await screen.change();
      screen.close();
    };
    await old();
    for (const on of [false, true]) {
      const now = choice();
      expect(now.useKeepScreenOnChoice.getState().on).toBe(!on);
      now.setKeepScreenOn(on);
      await old();
      expect(choice().useKeepScreenOnChoice.getState().on).toBe(on);
    }
  });

  // The released versions have no route from a file (#933): they neither show it nor remove it,
  // so a withdrawn version that kept one leaves it on the phone, unreadable to them.
  test('the route from a file stays through a withdrawn patch and opens after its return', async () => {
    jest.doMock(`${PRESENT}/ride/routeGuideSwitch`, () => ({ ROUTE_GUIDE_ENABLED: true }));
    const route = { name: null, segments: [[{ lat: 0, lon: 0 }, { lat: 0, lon: 0.001 }]] };
    const kept = () => {
      const fromVersion = launch(PRESENT);
      signIn(fromVersion);
      const owners = fromVersion<typeof import('../../src/services/gpsOwner')>('services/gpsOwner');
      const guide = fromVersion<typeof import('../../src/services/guideRouteStore')>('services/guideRouteStore');
      return { ...guide, session: { owner: 1, epoch: owners.getGpsSessionEpoch() } };
    };
    const first = kept();
    await expect(first.saveGuideRoute(route, first.session)).resolves.toBe('saved');
    const old = launch(before.source);
    await tokens(old).setTokens('access', 'refresh');
    await tokens(old).clearTokens();
    const screen = await draw(launch(before.source));
    await screen.change();
    screen.close();
    await expect(kept().loadGuideRoute()).resolves.toEqual(route);
    jest.dontMock(`${PRESENT}/ride/routeGuideSwitch`);
  });

  // The released versions do not know the marker of the map (#719): it has to outlive them.
  test('a running map marker stays through a withdrawn patch and is then taken for a crash', async () => {
    const guard = (fromVersion: Use) => fromVersion<typeof import('../../src/map/mapCrashGuard')>('map/mapCrashGuard');
    expect(guard(launch(present.source)).armMap('7')).toBe(true);
    const screen = await draw(launch(before.source));
    await screen.change();
    screen.close();
    const after = guard(launch(present.source));
    expect(after.mapState('7')).toBe('manual');
    expect(after.armMap('7')).toBe(false);
  });

  // A value only the other version knows: the app starts with the usual one.
  describe.each([before, present])('settings nobody knows: $name', ({ source }) => {
    test.each(['', 'de', '{', 'null', '7', '{"a":1}', '["x",null]'])('%p', async (value) => {
      const store = createMMKV();
      for (const key of ['mobile-locale', 'theme_mode', 'platform_notice_dismissed_ids']) store.set(key, value);
      const screen = await draw(launch(source));
      expect(screen.now()).toEqual({ locale: 'pl', start: 'object', theme: 'grandPrix', notice: 1 });
      await screen.change();
      expect(screen.now()).toEqual({ locale: 'en', start: 'object', theme: 'grandPrixNight', notice: 2 });
      screen.close();
    });
  });
});
