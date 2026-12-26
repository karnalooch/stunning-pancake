/** "Simple ride screen": off until the rider turns it on, and off when nobody knows (#719). */
const mockStore = { getString: jest.fn(), set: jest.fn() };
jest.mock('../../src/bootstrap/storage', () => ({ getAppStorage: () => mockStore }));

type Switch = typeof import('../../src/ride/simpleRide');
/** The app starts again. */
function start(): Switch {
  jest.resetModules();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('../../src/ride/simpleRide');
}
const isOn = (from: Switch) => from.useSimpleRide.getState().on;

beforeEach(() => {
  mockStore.getString.mockReset();
  mockStore.set.mockReset();
});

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
  app.setSimpleRide(true);
  expect(isOn(app)).toBe(true);
  app = start();
  expect(isOn(app)).toBe(true);
  app.setSimpleRide(false);
  expect(isOn(app)).toBe(false);
  expect(isOn(start())).toBe(false);
  expect([...kept.keys()]).toEqual(['simple_ride_screen']);
});

test('a write that fails: the choice holds until the app is closed', () => {
  mockStore.set.mockImplementation(() => {
    throw new Error('storage');
  });
  const app = start();
  app.setSimpleRide(true);
  expect(isOn(app)).toBe(true);
  expect(isOn(start())).toBe(false);
});
