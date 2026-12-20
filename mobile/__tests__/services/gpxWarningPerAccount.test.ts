/** What a GPX file shows is read once by every account, not once on the phone (#517). */
const mockStore = new Map<string, string>();
jest.mock('../../src/bootstrap/storage', () => ({
  getAppStorage: () => ({
    getString: (key: string) => mockStore.get(key),
    set: (key: string, value: string) => void mockStore.set(key, value),
  }),
}));

import { setActiveGpsOwner } from '../../src/services/gpsOwner';
import { RiderPreferencesService } from '../../src/services/RiderPreferencesService';

const seen = () => RiderPreferencesService.isGpxWarningSeen();

test('each account reads the warning once', () => {
  setActiveGpsOwner(1);
  expect(seen()).toBe(false);
  RiderPreferencesService.setGpxWarningSeen();
  expect(seen()).toBe(true);

  setActiveGpsOwner(2);
  expect(seen()).toBe(false);

  setActiveGpsOwner(1);
  expect(seen()).toBe(true);
});

test('without a known account nothing is remembered', () => {
  setActiveGpsOwner(null);
  mockStore.clear();
  RiderPreferencesService.setGpxWarningSeen();
  expect([seen(), mockStore.size]).toEqual([false, 0]);
});
