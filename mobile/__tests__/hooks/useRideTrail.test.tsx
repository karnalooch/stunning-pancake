/** The position and the line of the ride map (#719, P6b): the hook over `readTrail`. */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

let mockNow = 0;
jest.mock('../../src/services/monotonicClock', () => ({ monotonicNowMs: () => mockNow }));

import { useRideTrail, type RideTrailFacts } from '../../src/hooks/useRideTrail';

/** Every answer of the hook, in the order of the renders. */
let seen: ReturnType<typeof useRideTrail>[] = [];
function Screen(facts: RideTrailFacts) {
  seen.push(useRideTrail(facts));
  return null;
}
let tree: TestRenderer.ReactTestRenderer | undefined;
let facts: RideTrailFacts;
function show(change: Partial<RideTrailFacts>, afterMs = 2_000) {
  mockNow += afterMs;
  facts = { ...facts, ...change };
  act(() => void (tree ? tree.update(<Screen {...facts} />) : (tree = TestRenderer.create(<Screen {...facts} />))));
  return seen.at(-1)!;
}

beforeEach(() => {
  facts = { accountId: 1, rideId: '7', coord: null, gpsSignal: true, paused: false };
  seen = [];
});
afterEach(() => {
  act(() => tree?.unmount());
  tree = undefined;
});

test('the same value in a new array gives the same position and line', () => {
  show({ coord: [21, 52] });
  const first = show({ coord: [21, 52.0001] });
  const again = show({ coord: [21, 52.0001] });
  expect(again.position).toBe(first.position);
  expect(again.segments).toBe(first.segments);
  expect(again.segments).toEqual([[[21, 52], [21, 52.0001]]]);
});

test.each([
  ['ride', { rideId: '8' }],
  ['account', { accountId: 2 }],
  ['end of the ride', { rideId: null }],
] as const)('another %s starts with nothing, in the first render already', (_name, change) => {
  show({ coord: [21, 52] });
  show({ coord: [21, 52.0001] });
  seen = [];
  show({ ...change, coord: null });
  expect(seen.length).toBeGreaterThan(0);
  for (const view of seen) expect(view).toMatchObject({ position: null, segments: [] });
});
