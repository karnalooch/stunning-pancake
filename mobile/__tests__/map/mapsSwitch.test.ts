/** The one switch of the maps: off until the rider turns it on, and off when nobody knows (#719). */
const mockStore = { getString: jest.fn(), set: jest.fn(), delete: jest.fn(), contains: jest.fn() };
jest.mock('../../src/bootstrap/storage', () => ({ getAppStorage: () => mockStore }));
const mockClear = jest.fn();
jest.mock('@maplibre/maplibre-react-native', () => ({ OfflineManager: { clearAmbientCache: () => mockClear() } }));

type Switch = typeof import('../../src/map/mapsSwitch');
/** The app starts again. */
function start(): Switch {
  jest.resetModules();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('../../src/map/mapsSwitch');
}
const isOn = (from: Switch) => from.useMapsSwitch.getState().on;

beforeEach(() => {
  mockStore.getString.mockReset();
  mockStore.set.mockReset();
  mockStore.delete.mockReset();
  mockStore.contains.mockReset();
  mockClear.mockReset().mockResolvedValue(undefined);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => void jest.restoreAllMocks());
const fail = () => {
  throw new Error('storage');
};
/** A phone that already holds the consent; a delete removes it. */
function consented() {
  const kept = new Map<string, string>([['maps_enabled', 'true']]);
  mockStore.getString.mockImplementation((key: string) => kept.get(key));
  mockStore.set.mockImplementation((key: string, value: string) => void kept.set(key, value));
  mockStore.delete.mockImplementation((key: string) => kept.delete(key));
  mockStore.contains.mockImplementation((key: string) => kept.has(key));
  return kept;
}

test.each([undefined, '', 'false', 'TRUE', '1', '{', 'null'])('stored %p: off', (value) => {
  mockStore.getString.mockReturnValue(value);
  expect(isOn(start())).toBe(false);
  expect(mockStore.set).not.toHaveBeenCalled();
});

test('a read that fails: off, and the app starts', () => {
  mockStore.getString.mockImplementation(() => {
    throw new Error('storage');
  });
  expect(isOn(start())).toBe(false);
});

test('turned on and off: at once and after a restart, and nothing else is written', () => {
  const kept = new Map<string, string>();
  mockStore.getString.mockImplementation((key: string) => kept.get(key));
  mockStore.set.mockImplementation((key: string, value: string) => void kept.set(key, value));
  let app = start();
  app.setMapsOn(true);
  expect(isOn(app)).toBe(true);
  app = start();
  expect(isOn(app)).toBe(true);
  app.setMapsOn(false);
  expect(isOn(app)).toBe(false);
  expect(isOn(start())).toBe(false);
  expect([...kept.keys()]).toEqual(['maps_enabled']);
});

test('a write that fails: the choice holds until the app is closed', () => {
  mockStore.set.mockImplementation(() => {
    throw new Error('storage');
  });
  const app = start();
  app.setMapsOn(true);
  expect(isOn(app)).toBe(true);
  expect(isOn(start())).toBe(false);
});

test('turned off: the tiles are cleared; turned on: they stay', () => {
  consented();
  const app = start();
  app.setMapsOn(true);
  expect(mockClear).not.toHaveBeenCalled();
  app.setMapsOn(false);
  expect(mockClear).toHaveBeenCalledTimes(1);
});

test.each([
  ['throws', () => mockClear.mockImplementation(fail)],
  ['rejects', () => mockClear.mockRejectedValue(new Error('cache'))],
])('clearing that %s: the maps are off and stored as off all the same', async (_how, broken) => {
  consented();
  broken();
  const app = start();
  app.setMapsOn(false);
  await new Promise(setImmediate);
  expect([isOn(app), isOn(start())]).toEqual([false, false]);
  expect(console.warn).toHaveBeenCalledTimes(1);
});

test('"off" that cannot be written: the key is removed, so off after a restart, and nothing to tell', () => {
  const kept = consented();
  mockStore.set.mockImplementation(fail);
  const app = start();
  app.setMapsOn(false);
  expect(app.useMapsSwitch.getState()).toEqual({ on: false, offNotSaved: false });
  expect([...kept.keys()]).toEqual([]);
  expect(isOn(start())).toBe(false);
});

test('"off" that can be neither written nor removed: said, until the choice is stored again', () => {
  const kept = consented();
  mockStore.set.mockImplementation(fail);
  mockStore.delete.mockImplementation(fail);
  const app = start();
  app.setMapsOn(false);
  expect(app.useMapsSwitch.getState()).toEqual({ on: false, offNotSaved: true });
  expect(mockClear).toHaveBeenCalledTimes(1);
  // What the warning is about: the next start reads the old consent.
  expect(isOn(start())).toBe(true);

  mockStore.set.mockImplementation((key: string, value: string) => void kept.set(key, value));
  app.setMapsOn(false);
  expect(app.useMapsSwitch.getState()).toEqual({ on: false, offNotSaved: false });
});

// react-native-mmkv does not throw when a removal fails, it answers `false`.
test('"off" that cannot be written, and a removal that answers false and leaves the key: said', () => {
  const kept = consented();
  mockStore.set.mockImplementation(fail);
  mockStore.delete.mockReturnValue(false);
  const app = start();
  app.setMapsOn(false);
  expect(app.useMapsSwitch.getState()).toEqual({ on: false, offNotSaved: true });
  expect([...kept.keys()]).toEqual(['maps_enabled']);
});

test('"off" that cannot be written, a removal that answers false but there is no key: nothing to tell', () => {
  mockStore.set.mockImplementation(fail);
  mockStore.delete.mockReturnValue(false);
  mockStore.contains.mockReturnValue(false);
  const app = start();
  app.setMapsOn(false);
  expect(app.useMapsSwitch.getState()).toEqual({ on: false, offNotSaved: false });
});

test('"on" that cannot be written: nothing removed and nothing to tell', () => {
  mockStore.set.mockImplementation(fail);
  const app = start();
  app.setMapsOn(true);
  expect(app.useMapsSwitch.getState()).toEqual({ on: true, offNotSaved: false });
  expect(mockStore.delete).not.toHaveBeenCalled();
});
