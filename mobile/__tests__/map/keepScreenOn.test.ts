/** "Keep the screen on with the map": on until the rider turns it off (#719). */
const mockStore = { getString: jest.fn(), set: jest.fn() };
jest.mock('../../src/bootstrap/storage', () => ({ getAppStorage: () => mockStore }));

type Choice = typeof import('../../src/map/keepScreenOn');
/** The app starts again. */
function start(): Choice {
  jest.resetModules();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('../../src/map/keepScreenOn');
}
const isOn = (from: Choice) => from.useKeepScreenOnChoice.getState().on;

beforeEach(() => {
  mockStore.getString.mockReset();
  mockStore.set.mockReset();
});

test.each([undefined, '', 'true', 'FALSE', '0', '{'])('stored %p: on', (value) => {
  mockStore.getString.mockReturnValue(value);
  expect(isOn(start())).toBe(true);
  expect(mockStore.set).not.toHaveBeenCalled();
});

test('a read that fails: the default, and the app starts', () => {
  mockStore.getString.mockImplementation(() => {
    throw new Error('storage');
  });
  expect(isOn(start())).toBe(true);
});

test('turned off and on: at once and after a restart', () => {
  const kept = new Map<string, string>();
  mockStore.getString.mockImplementation((key: string) => kept.get(key));
  mockStore.set.mockImplementation((key: string, value: string) => void kept.set(key, value));
  let app = start();
  app.setKeepScreenOn(false);
  expect(isOn(app)).toBe(false);
  app = start();
  expect(isOn(app)).toBe(false);
  app.setKeepScreenOn(true);
  expect(isOn(start())).toBe(true);
  expect([...kept.keys()]).toEqual(['map_keep_screen_on']);
});

test('a write that fails: the choice holds until the app is closed', () => {
  mockStore.set.mockImplementation(() => {
    throw new Error('storage');
  });
  const app = start();
  app.setKeepScreenOn(false);
  expect(isOn(app)).toBe(false);
  expect(isOn(start())).toBe(true);
});
