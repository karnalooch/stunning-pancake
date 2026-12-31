/** Level, XP and days in a row belong to one account, also on a shared phone (#515). */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

const mockMem = new Map<string, string>();
jest.mock('../../src/services/mmkvStorage', () => ({
  createAppMmkv: () => ({
    getString: (key: string) => mockMem.get(key),
    set: (key: string, value: string) => void mockMem.set(key, value),
    delete: (key: string) => void mockMem.delete(key),
    getAllKeys: () => [...mockMem.keys()],
  }),
}));
jest.mock('../../src/services/EngagementAnalytics', () => ({ trackEngagement: () => undefined }));
jest.mock('../../src/services/TriggerEngine', () => ({
  triggerEngine: { push: () => undefined },
  TriggerPriority: {},
}));

import { setOnboardingCompleteForUser, setOnboardingCompleteGlobal } from '../../src/bootstrap/storage';
import { loadProgression, recordRideComplete } from '../../src/game/progression';
import { loadDailyQuests, syncRideQuestProgress } from '../../src/game/quests';
import { useGameProgress } from '../../src/hooks/useGameProgress';
import { settleSharedData } from '../../src/services/accountKeys';
import { lockGpsOwner, setActiveGpsOwner, setOfflineGpsOwner } from '../../src/services/gpsOwner';

const A = 1;
const B = 12;
const OLD = { schemaVersion: 1, xp: 1640, streakDays: 6, lastActiveDate: '2026-12-01', totalRides: 9 };
const seen = () => {
  const { xp, streakDays, totalRides } = loadProgression();
  return [xp, streakDays, totalRides];
};
const NOTHING = [0, 0, 0];
const stored = () => [...mockMem.values()].some((value) => value.includes('1640'));

beforeEach(() => {
  mockMem.clear();
  setActiveGpsOwner(null);
});

test('two accounts in turn: each sees and adds only its own', () => {
  setActiveGpsOwner(A);
  recordRideComplete(10, 30);
  syncRideQuestProgress(10, 30);
  const ofA = seen();
  expect(ofA[2]).toBe(1);

  setActiveGpsOwner(null); // signed out: nobody's progress, and nothing is written
  expect(seen()).toEqual(NOTHING);
  recordRideComplete(5, 5);

  setActiveGpsOwner(B);
  expect(seen()).toEqual(NOTHING);
  expect(loadDailyQuests().quests.some((quest) => quest.completed)).toBe(false);
  recordRideComplete(1, 1);
  expect(seen()).toEqual([12, 1, 1]);

  lockGpsOwner(); // an expired session
  expect(seen()).toEqual(NOTHING);
  setOfflineGpsOwner(A); // back, also without coverage
  expect(seen()).toEqual(ofA);
  expect(loadDailyQuests().quests.some((quest) => quest.completed)).toBe(true);
  setActiveGpsOwner(B);
  expect(seen()).toEqual([12, 1, 1]);
});

test('an open screen follows the account', () => {
  setActiveGpsOwner(A);
  recordRideComplete(100, 0);
  let level = 0;
  const Reader = () => {
    level = useGameProgress().level;
    return null;
  };
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => void (tree = TestRenderer.create(<Reader />)));
  expect(level).toBe(3);
  act(() => setActiveGpsOwner(B));
  expect(level).toBe(1);
  act(() => setActiveGpsOwner(A));
  expect(level).toBe(3);
  act(() => tree.unmount());
});

describe('the progress shared by the whole phone in the older version', () => {
  beforeEach(() => void mockMem.set('game_progression_v1', JSON.stringify(OLD)));

  test('goes once to the only account that used the app, also when another signs in first', () => {
    setOnboardingCompleteForUser(A);
    settleSharedData();
    setOnboardingCompleteForUser(B);
    setActiveGpsOwner(B);
    expect(seen()).toEqual(NOTHING);
    setActiveGpsOwner(A);
    expect(seen()).toEqual([1640, 6, 9]);
    recordRideComplete(1, 0);
    settleSharedData(); // the next launch changes nothing
    expect(seen()[0]).toBe(1650);
  });

  test.each<[string, () => void]>([
    ['two accounts used the app', () => [A, B].forEach(setOnboardingCompleteForUser)],
    ['an old mark that names nobody', () => [setOnboardingCompleteForUser(A), setOnboardingCompleteGlobal()]],
    ['no mark', () => undefined],
  ])('%s: shown to no one, but not deleted', (_name, marks) => {
    marks();
    settleSharedData();
    for (const account of [A, B]) {
      setOnboardingCompleteForUser(account);
      settleSharedData();
      setActiveGpsOwner(account);
      expect(seen()).toEqual(NOTHING);
    }
    expect(stored()).toBe(true);
  });
});
