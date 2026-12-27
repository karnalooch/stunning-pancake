/** The position and the line of the ride map (#719, P6b): the hook over `readTrail`. */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

let mockNow = 0;
jest.mock('../../src/services/monotonicClock', () => ({ monotonicNowMs: () => mockNow }));

import { useRideTrail, type RideTrailFacts } from '../../src/hooks/useRideTrail';
import { onRecordedLineLeft, showRecordedLine } from '../../src/ride/recordedLine';
import type { TrailPoint } from '../../src/ride/rideTrail';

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
  facts = { accountId: 1, rideId: '7', coord: null, gpsSignal: true, paused: false, distanceKm: 0 };
  seen = [];
});
afterEach(() => {
  act(() => tree?.unmount());
  tree = undefined;
  showRecordedLine(null);
});

test('the same value in a new array gives the same position and line', () => {
  show({ coord: [21, 52] });
  const first = show({ coord: [21, 52.0001] });
  const again = show({ coord: [21, 52.0001] });
  expect(again.position).toBe(first.position);
  expect(again.segments).toBe(first.segments);
  expect(again.segments).toEqual([[[21, 52], [21, 52.0001]]]);
});

test('whether the line of the screen has the beginning is told when it begins, and stays (#964)', () => {
  show({ coord: [21, 52] });
  // The ride gets longer than its line: the line loses points when it is long.
  expect(show({ coord: [21, 52.0001], distanceKm: 40 }).fromStart).toBe(true);
  // This one began in the middle of its ride.
  show({ rideId: '8', coord: [21, 52.0002], distanceKm: 3 });
  expect(show({ coord: [21, 52.0003] }).fromStart).toBe(false);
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

describe('the line of the recording (#964)', () => {
  const dark: TrailPoint[][] = [[[21, 52], [21, 52.0001], [21, 52.0002], [21, 52.0003]]];
  const record = (ride: string, segments = dark, gapped = false) => act(() => showRecordedLine({ ride, segments, gapped, fromStart: true }));

  test('is drawn instead of the one of the screen, with the rider at its end and without its gap', () => {
    show({ coord: [21, 52] });
    show({ coord: [21, 52.0001] });
    const own = show({ coord: [21, 52.0003] }, 600_000); // a dark screen
    expect(own).toMatchObject({ gapped: true, recorded: false });
    record('1/7');
    expect(seen.at(-1)).toEqual({ position: dark[0]![3], segments: dark, gapped: false, fromStart: true, recorded: true });
    // The same line again changes nothing for the map.
    const before = seen.at(-1)!;
    const after = show({ coord: [21, 52.0003] });
    expect(after.position).toBe(before.position);
    expect(after.segments).toBe(before.segments);
  });

  test('of another ride or account is never drawn', () => {
    show({ coord: [21, 52] });
    for (const ride of ['1/8', '2/7', 'null/7']) {
      record(ride);
      expect(seen.at(-1)).toMatchObject({ position: [21, 52], recorded: false });
    }
    expect(show({ accountId: null, rideId: null, coord: null })).toMatchObject({ position: null, segments: [] });
  });

  test('waits for a position of this ride, and after an error the line of the screen is back', () => {
    record('1/7');
    expect(show({ coord: null })).toMatchObject({ position: null, segments: [] });
    show({ coord: [21, 52] });
    expect(show({ coord: [21, 52.0001] }).recorded).toBe(true);
    act(() => showRecordedLine(null));
    expect(seen.at(-1)).toMatchObject({ segments: [[[21, 52], [21, 52.0001]]], recorded: false });
  });

  test('whoever keeps it hears when the screen leaves the ride', () => {
    const left = jest.fn();
    onRecordedLineLeft(left);
    show({ coord: [21, 52] });
    show({ coord: [21, 52.0001] });
    expect(left).not.toHaveBeenCalled();
    show({ rideId: null, coord: null });
    expect(left).toHaveBeenCalledTimes(1);
    act(() => tree!.unmount());
    expect(left).toHaveBeenCalledTimes(2);
    tree = undefined;
    onRecordedLineLeft(() => undefined);
  });
});
