/**
 * The marker of a running map (#719, P6a). Each test name starts with the condition it guards.
 * A killed process is the module loaded anew over the same memory of the phone.
 */
import * as fs from 'node:fs';

type Guard = typeof import('../../src/map/mapCrashGuard');

let kept = new Map<string, string>();
/** What the next writes do: store, throw, or drop silently like the fallback storage. */
let writes: 'work' | 'throw' | 'drop';
let reads: 'work' | 'throw';
const storage = {
  getString: (key: string) => {
    if (reads === 'throw') throw new Error('read');
    return kept.get(key);
  },
  set: (key: string, value: string) => {
    if (writes === 'throw') throw new Error('write');
    if (writes === 'work') kept.set(key, value);
  },
};
jest.mock('../../src/bootstrap/storage', () => ({ getAppStorage: () => storage }));
/** Time that passes while no timer runs, as in the background. */
let mockSlept = 0;
jest.mock('../../src/services/monotonicClock', () => ({ monotonicNowMs: () => performance.now() + mockSlept }));

/** The app goes behind or comes back in front; only the running process hears it. */
let goTo: (state: 'active' | 'background') => void;

/** The process dies with all its timers, and the app starts again. */
function start(): Guard {
  jest.clearAllTimers();
  let guard!: Guard;
  jest.isolateModules(() => {
    const { AppState } = require('react-native') as { AppState: { currentState: string; addEventListener: unknown } };
    const listeners: ((state: string) => void)[] = [];
    AppState.currentState = 'active';
    AppState.addEventListener = (_type: string, listener: (state: string) => void) => {
      listeners.push(listener);
      return { remove: () => undefined };
    };
    goTo = (state) => {
      AppState.currentState = state;
      listeners.forEach((listener) => listener(state));
    };
    guard = require('../../src/map/mapCrashGuard') as Guard;
  });
  return guard;
}
const stored = () => JSON.parse(kept.get('map_crash_guard_v1')!) as Record<string, unknown>;
const paused = (rideId: string) => ({ rideId, paused: true });
const passed = (ms = 5_000) => jest.advanceTimersByTime(ms);

/** The map mounts in this ride and the app dies with it. */
function crash(rideId: string): Guard {
  const guard = start();
  expect(guard.armMap(rideId)).toBe(true);
  return start();
}

beforeEach(() => {
  kept = new Map();
  writes = 'work';
  reads = 'work';
  mockSlept = 0;
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

describe('M1: stored and read back before the map mounts', () => {
  test('M1: the marker with the ride and the count is there when the answer is yes', () => {
    expect(start().armMap('7')).toBe(true);
    expect(stored()).toEqual({ rideId: '7', failures: 0, held: false, running: true });
  });

  test.each(['throw', 'drop'] as const)('M1: a write that does not stay (%s) forbids the map', (how) => {
    const guard = start();
    writes = how;
    expect(guard.armMap('7')).toBe(false);
    writes = 'work';
    passed();
    expect(start().armMap('7')).toBe(true);
  });

  test('M1: a memory that cannot be read forbids the map and says so', () => {
    const guard = start();
    reads = 'throw';
    expect(guard.armMap('7')).toBe(false);
    expect(guard.mapState('7')).toBe('unavailable');
    expect(guard.allowMapAgain(paused('7'))).toBe(false);
    expect(() => guard.releaseMap()).not.toThrow();
    expect(kept.size).toBe(0);
  });

  test('M1: the memory of the app and nothing else, one key, never the GPS store', () => {
    crash('7').allowMapAgain(paused('7'));
    expect([...kept.keys()]).toEqual(['map_crash_guard_v1']);
    const source = fs.readFileSync(`${__dirname}/../../src/map/mapCrashGuard.ts`, 'utf8');
    expect(source.match(/from '[^']+'/g)).toEqual(["from 'react-native'", "from '../bootstrap/storage'", "from '../services/monotonicClock'"]);
  });
});

describe('M2: the marker goes a few seconds after the map', () => {
  test('M2: a death within those seconds still counts', () => {
    const guard = start();
    guard.armMap('7');
    guard.releaseMap();
    passed(4_999);
    expect(start().mapState('7')).toBe('manual');
  });

  test('M2: after them nothing is left of it', () => {
    const guard = start();
    guard.armMap('7');
    guard.releaseMap();
    passed();
    expect(start().mapState('7')).toBe('ready');
    expect(stored()).toEqual({ rideId: '7', failures: 0, held: false, running: false });
  });

  test('M2: in the background the timers stand: a position after 6 s takes the marker away', () => {
    const guard = start();
    guard.armMap('7');
    guard.releaseMap();
    mockSlept = 6_000;
    guard.releaseIfDue();
    expect(start().mapState('7')).toBe('ready');
  });

  test('M2: in the background a death after 3 s still counts, also with a position then', () => {
    const guard = start();
    guard.armMap('7');
    guard.releaseMap();
    mockSlept = 3_000;
    guard.releaseIfDue();
    expect(start().mapState('7')).toBe('manual');
  });

  test('M2: a position takes nothing away from a map that is mounted', () => {
    const guard = start();
    guard.armMap('7');
    guard.releaseMap();
    expect(guard.armMap('7')).toBe(true);
    mockSlept = 60_000;
    guard.releaseIfDue();
    expect(start().mapState('7')).toBe('manual');
  });

  test('M2: a timer that runs a moment early waits for the rest', () => {
    const guard = start();
    guard.armMap('7');
    guard.releaseMap();
    mockSlept = -1;
    passed();
    expect(stored().running).toBe(true);
    passed(1);
    expect(stored().running).toBe(false);
  });

  test('M2: a map mounted again within them keeps its marker', () => {
    const guard = start();
    guard.armMap('7');
    guard.releaseMap();
    passed(3_000);
    expect(guard.armMap('7')).toBe(true);
    passed(60_000);
    expect(start().mapState('7')).toBe('manual');
  });

  test('M2: the own running marker is not a crash', () => {
    const guard = start();
    guard.armMap('7');
    expect(guard.mapState('7')).toBe('ready');
    expect(guard.armMap('7')).toBe(true);
  });

  test('M2: a removal that cannot be stored costs only the map', () => {
    const guard = start();
    guard.armMap('7');
    guard.releaseMap();
    writes = 'throw';
    expect(() => passed()).not.toThrow();
    writes = 'work';
    expect(guard.mapState('7')).toBe('ready');
    expect(start().mapState('7')).toBe('manual');
  });
});

describe('M2: the return, when the native map let go behind wakes up', () => {
  /** The map goes with the screen; its marker goes with a position 6 s later. */
  function behind(guard: Guard): void {
    goTo('background');
    guard.releaseMap();
    mockSlept += 6_000;
    guard.releaseIfDue();
    expect(stored().running).toBe(false);
  }

  test('M2: a death right after the return counts, also when no map is to come back', () => {
    const guard = start();
    guard.armMap('7');
    behind(guard);
    goTo('active'); // nobody arms the map again
    expect(stored()).toEqual({ rideId: '7', failures: 0, held: false, running: true });
    expect(start().mapState('7')).toBe('manual');
  });

  test('M2: 5 s after the return nothing is left of it, and the next return marks nothing', () => {
    const guard = start();
    guard.armMap('7');
    behind(guard);
    goTo('active');
    passed(4_999);
    expect(stored().running).toBe(true);
    passed(1);
    expect(stored().running).toBe(false);
    goTo('background');
    goTo('active');
    expect(stored().running).toBe(false);
    expect(start().mapState('7')).toBe('ready');
  });

  test('M2: a return before the marker went: its 5 s begin anew', () => {
    const guard = start();
    guard.armMap('7');
    goTo('background');
    guard.releaseMap();
    passed(4_000);
    goTo('active');
    passed(4_999);
    expect(stored().running).toBe(true);
    passed(1);
    expect(stored().running).toBe(false);
  });

  test('M2: a map that comes back keeps the marker for as long as it runs', () => {
    const guard = start();
    guard.armMap('7');
    behind(guard);
    goTo('active');
    expect(stored().running).toBe(true); // before anything arms it
    expect(guard.armMap('7')).toBe(true);
    passed(60_000);
    behind(guard);
    // This time the screen hears of the return before the guard does.
    expect(guard.armMap('7')).toBe(true);
    goTo('active');
    passed(60_000);
    expect(start().mapState('7')).toBe('manual');
  });

  test('M2/M3: the hold and the count outlive the return, and a death then is the second failure', () => {
    const guard = start();
    guard.armMap('7');
    guard.reportMapError('7');
    behind(guard);
    goTo('active');
    expect(stored()).toEqual({ rideId: '7', failures: 1, held: true, running: true });
    expect(guard.mapState('7')).toBe('manual');
    expect(guard.armMap('7')).toBe(false);
    expect(start().mapState('7')).toBe('off-for-ride');
  });

  test('M2: a memory that cannot be read at the return: the next return marks it', () => {
    const guard = start();
    guard.armMap('7');
    behind(guard);
    reads = 'throw';
    expect(() => goTo('active')).not.toThrow();
    reads = 'work';
    goTo('active');
    expect(stored().running).toBe(true);
  });
});

describe('M3: after a crash', () => {
  test('M3: a start with the marker leaves the map off, however often the app starts again', () => {
    for (const guard of [crash('7'), start(), start()]) {
      expect(guard.armMap('7')).toBe(false);
      expect(guard.mapState('7')).toBe('manual');
    }
    expect(stored()).toEqual({ rideId: '7', failures: 1, held: true, running: false, closed: true });
  });

  test('which failure waits for an answer: in which ride, and whether the app closed with it', () => {
    expect(crash('7').mapFailure()).toEqual({ rideId: '7', closed: true });
    const guard = start();
    expect(guard.allowMapAgain(paused('7'))).toBe(true);
    expect(guard.mapFailure()).toBeNull();
    expect(guard.armMap('8')).toBe(true);
    guard.reportMapError('8');
    expect(guard.mapFailure()).toEqual({ rideId: '8', closed: false });
  });

  test('M3: the rider turns it on on a pause, not while riding and not without the number of the ride', () => {
    const guard = crash('7');
    expect(guard.allowMapAgain({ rideId: '7', paused: false })).toBe(false);
    expect(guard.allowMapAgain({ rideId: null, paused: true })).toBe(false);
    expect(guard.armMap('7')).toBe(false);
    expect(guard.allowMapAgain(paused('7'))).toBe(true);
    expect(guard.armMap('7')).toBe(true);
  });

  test('M3: two kills in a row: off until the ride ends', () => {
    crash('7').allowMapAgain(paused('7'));
    const guard = crash('7');
    expect(guard.mapState('7')).toBe('off-for-ride');
    expect(guard.allowMapAgain(paused('7'))).toBe(false);
    expect(guard.armMap('7')).toBe(false);
    expect(start().mapState('7')).toBe('off-for-ride');
  });

  test('M3: a JS error is a failure like a crash, and several errors of one map are one', () => {
    const guard = start();
    guard.armMap('7');
    guard.reportMapError('7');
    guard.reportMapError('7');
    guard.releaseMap();
    passed();
    expect(guard.mapState('7')).toBe('manual');
    expect(guard.armMap('7')).toBe(false);
    expect(start().mapState('7')).toBe('manual');
    expect(stored().failures).toBe(1);
  });

  test.each(['crash', 'error'])('M3: after one failure a second one by %s ends the map for the ride', (second) => {
    const guard = crash('7');
    guard.allowMapAgain(paused('7'));
    guard.armMap('7');
    if (second === 'error') guard.reportMapError('7');
    expect((second === 'error' ? guard : start()).mapState('7')).toBe('off-for-ride');
  });

  test('M2/M3: a death while a map that threw is being taken down counts too', () => {
    const guard = start();
    guard.armMap('7');
    guard.reportMapError('7');
    guard.releaseMap();
    expect(start().mapState('7')).toBe('off-for-ride');
  });

  test.each(['throw', 'drop'] as const)('M3: an error that cannot be stored (%s) forbids the map', (how) => {
    const guard = start();
    guard.armMap('7');
    writes = how;
    guard.reportMapError('7');
    writes = 'work';
    guard.releaseMap(); // the map is taken down, and its marker has to stay
    passed();
    expect(guard.armMap('7')).toBe(false);
    expect(guard.allowMapAgain(paused('7'))).toBe(false);
    expect(guard.mapState('7')).toBe('unavailable');
    // The next run still finds the running marker and takes it for a crash.
    expect(start().mapState('7')).toBe('manual');
  });

  test('M3: a failure lost while the marker waits to go keeps the marker', () => {
    const guard = start();
    guard.armMap('7');
    guard.releaseMap();
    writes = 'throw';
    guard.reportMapError('7');
    writes = 'work';
    passed();
    expect(start().mapState('7')).toBe('manual');
  });

  test('M3: a crash that cannot be stored yet is counted once, later', () => {
    start().armMap('7');
    const guard = start();
    writes = 'throw';
    expect(guard.armMap('7')).toBe(false);
    expect(guard.mapState('7')).toBe('manual');
    writes = 'work';
    expect(start().mapState('7')).toBe('manual');
    expect(stored().failures).toBe(1);
  });

  test('M3: another ride, or none: still only by hand', () => {
    const guard = crash('7');
    expect(guard.armMap('8')).toBe(false);
    expect(guard.mapState(null)).toBe('manual');
    expect(guard.allowMapAgain(null)).toBe(true);
    expect(guard.armMap('8')).toBe(true);
  });

  test('M3: the count is that of one ride', () => {
    crash('7').allowMapAgain(paused('7'));
    let guard = crash('8');
    expect(guard.mapState('8')).toBe('manual'); // the first one of ride 8
    expect(guard.allowMapAgain(paused('8'))).toBe(true);
    guard = crash('8');
    expect(guard.mapState('8')).toBe('off-for-ride');
    // Ride 8 is over: by hand, before the next ride or on its pause.
    expect(guard.mapState('9')).toBe('manual');
    expect(guard.allowMapAgain(paused('9'))).toBe(true);
    expect(guard.armMap('9')).toBe(true);
    expect(stored().failures).toBe(0);
  });

  test('M3: a failure of an earlier ride does not count in the next one', () => {
    crash('7').allowMapAgain(null);
    expect(crash('8').mapState('8')).toBe('manual');
  });

  test.each([
    '',
    '{',
    'null',
    '7',
    '[]',
    '{"rideId":7,"failures":0,"held":false,"running":false}',
    '{"rideId":"7","failures":-1,"held":false,"running":false}',
    '{"rideId":"7","failures":"2","held":false,"running":false}',
    '{"rideId":"7","failures":0,"held":"no","running":false}',
    '{"rideId":"7","failures":0,"held":false}',
  ])('M3: a damaged entry %p leaves the map off until turned on by hand', (value) => {
    kept.set('map_crash_guard_v1', value);
    const guard = start();
    expect(guard.mapState('7')).toBe('manual');
    expect(guard.armMap('7')).toBe(false);
    expect(guard.allowMapAgain(paused('7'))).toBe(true);
    expect(guard.armMap('7')).toBe(true);
  });

  test('a phone clock set back changes nothing: the count and the wait do not use it', () => {
    jest.setSystemTime(new Date('2026-12-26T12:00:00Z'));
    const guard = start();
    guard.armMap('7');
    guard.releaseMap();
    jest.setSystemTime(new Date('2001-01-01T00:00:00Z'));
    passed();
    expect(start().mapState('7')).toBe('ready');
    crash('7');
    jest.setSystemTime(new Date('1999-01-01T00:00:00Z'));
    expect(start().mapState('7')).toBe('manual');
  });
});
