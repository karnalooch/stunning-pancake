/** Where the map of the ride screen looks from (#964). */
import { RIDER_SIZE, RIDE_MAP_PITCH, cameraPadding, lookFrom, riderPlace } from '../../src/map/rideMapCamera';

test('the map turns and leans only when the direction is known and the rider wants it', () => {
  expect(lookFrom('navigation', 90)).toMatchObject({ bearing: 90, pitch: RIDE_MAP_PITCH });
  expect(lookFrom('navigation', 0)).toMatchObject({ bearing: 0, pitch: RIDE_MAP_PITCH });
  for (const flat of [lookFrom('navigation', null), lookFrom('above', 90), lookFrom('above', null)]) {
    expect(flat).toEqual({ bearing: 0, pitch: 0, share: 1 / 2 });
  }
});

test('MapLibre puts the position where the rider is drawn, and gets all four sides', () => {
  for (const [height, riderY] of [[300, 200], [300, 150], [300, 90]] as const) {
    const { top, bottom, left, right } = cameraPadding({ height, riderY });
    expect([(top + height - bottom) / 2, left, right]).toEqual([riderY, 0, 0]);
  }
  expect(cameraPadding({ height: 0, riderY: null })).toEqual({ top: 0, bottom: 0, left: 0, right: 0 });
});

test('the rider is never under the note, also in the smallest field with a note of three lines', () => {
  expect(riderPlace(420, 2 / 3, 324)).toBe(280);
  for (const height of [170, 200, 260, 320]) {
    for (const note of [48, 72]) {
      const noteY = height - 48 - note;
      if (noteY < 60) continue;
      const y = riderPlace(height, 2 / 3, noteY);
      expect(y + RIDER_SIZE / 2).toBeLessThanOrEqual(noteY);
      expect(y - RIDER_SIZE / 2).toBeGreaterThanOrEqual(0);
    }
  }
});
