/** What is written in "Send feedback" must not vanish (#557): the real screen, queue and store. */
import React from 'react';
import { AccessibilityInfo, AppState } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as mmkv from 'react-native-mmkv';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('react-native-safe-area-context', () =>
  jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../../src/hooks/useMotionPolicy', () => ({ useMotionPolicy: () => ({ allowSpriteAnim: false }) }));
let mockPoints = 3;
jest.mock('../../src/services/feedbackDiagnostics', () => ({
  collectDiagnostics: async () => ({ app_version: '0.3.14', pending_points: mockPoints }),
}));
const mockPost = jest.fn();
jest.mock('../../src/services/apiClient', () => ({ api: { post: (...args: unknown[]) => mockPost(...args) } }));
jest.mock('../../src/services/GpsSyncManager', () => ({ isRideTrackingActive: () => false }));
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: { addEventListener: () => () => undefined },
}));
let mockUuid = 0;
jest.mock('expo-crypto', () => ({
  randomUUID: () => `id-${(mockUuid += 1)}`,
  getRandomBytesAsync: async (size: number) => new Uint8Array(size).fill(7),
}));

import { FeedbackAlpine } from '../../src/screens/alpine/FeedbackAlpine';
import { NetworkAppError } from '../../src/services/appError';
import { DRAFT_SAVE_GAP_MS } from '../../src/services/feedbackDraft';
import * as feedbackQueue from '../../src/services/feedbackQueue';
import {
  __resetFeedbackQueueForTests,
  getFeedbackReports,
  saveFeedback,
  startFeedbackDelivery,
} from '../../src/services/feedbackQueue';
import { __closeFeedbackStorageForTests, openFeedbackStorage } from '../../src/services/feedbackStorage';
import { lockGpsOwner, setActiveGpsOwner } from '../../src/services/gpsOwner';

const secure = SecureStore as jest.Mocked<typeof SecureStore>;
const keys = new Map<string, string>();
let tree: TestRenderer.ReactTestRenderer | null = null;
let toBackground = () => undefined as void;

const wait = (ms = 0) => act(() => jest.advanceTimersByTimeAsync(ms));
const open = async () => {
  await act(async () => {
    tree = TestRenderer.create(<FeedbackAlpine from="settings" isRecording={false} onBack={() => undefined} />);
  });
  await wait();
};
const leave = async () => {
  await act(async () => tree?.unmount());
  tree = null;
};
/** The process ends: nobody unmounts the screen. */
const kill = () => {
  tree = null;
  __resetFeedbackQueueForTests();
  __closeFeedbackStorageForTests();
};
const find = (testID: string) => tree!.root.findAllByProps({ testID })[0];
const press = async (testID: string) => {
  await act(async () => void find(testID)!.props.onPress());
  await wait();
};
const write = (value: string) => act(async () => void find('feedback-message')!.props.onChangeText(value));
const written = () => find('feedback-message')!.props.value;
const pick = (label: string) =>
  act(async () => void tree!.root.findAll((n) => n.props.accessibilityLabel === label && n.props.onPress)[0]!.props.onPress());
const text = () =>
  tree!.root.findAllByType('Text' as never).map((n) => [n.props.children].flat().join('')).join('|');
const draftKeys = async () => (await openFeedbackStorage())!.getAllKeys().filter((key) => key.startsWith('draft:'));
const refuse = (status?: number) => async () => {
  throw new NetworkAppError('x', { status });
};

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-20T12:00:00Z') });
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, cb) => {
    toBackground = () => (cb as (state: string) => void)('background');
    return { remove: () => undefined } as never;
  });
  (mmkv as unknown as { __resetMMKVMock: () => void }).__resetMMKVMock();
  keys.clear();
  secure.isAvailableAsync.mockResolvedValue(true);
  secure.getItemAsync.mockImplementation(async (key) => keys.get(key) ?? null);
  secure.setItemAsync.mockImplementation(async (key, value) => void keys.set(key, value));
  mockPost.mockReset().mockImplementation(async (_url, body) => ({ data: { report_id: body.report_id } }));
  mockPoints = 3;
  mockUuid = 0;
  kill();
  setActiveGpsOwner(null);
  setActiveGpsOwner(1);
});
afterEach(async () => {
  await leave();
  kill();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('leaving at once and coming back: kind, text and the data switch are as left, the data are new', async () => {
  await open();
  await pick('Pomysł');
  await press('feedback-diagnostics');
  await write('Dodaj mapę');
  await leave();
  expect(JSON.stringify((await openFeedbackStorage())!.getString('draft:1'))).not.toContain('pending_points');
  mockPoints = 8;
  await open();
  expect(written()).toBe('Dodaj mapę');
  expect(find('feedback-lines')).toBeUndefined();
  await press('feedback-diagnostics');
  expect(text()).toContain('Punkty czekające na wysłanie: 8');
  await press('feedback-send');
  expect((await getFeedbackReports())[0]).toMatchObject({
    category: 'FEATURE',
    message: 'Dodaj mapę',
    diagnostics: { app_version: '0.3.14', pending_points: 8 },
  });
});

test('the app is killed while somebody writes without a break', async () => {
  await open();
  for (let i = 1; i <= 10; i += 1) {
    await write('a'.repeat(i));
    await wait(DRAFT_SAVE_GAP_MS / 4);
  }
  kill();
  await open();
  expect(written().length).toBeGreaterThanOrEqual(8);
});

test('going to the background writes at once', async () => {
  await open();
  await write('opis');
  toBackground();
  kill();
  await open();
  expect(written()).toBe('opis');
});

test('an expired session: after signing in again the text is there', async () => {
  await open();
  await write('opis');
  lockGpsOwner();
  await leave();
  setActiveGpsOwner(1);
  await open();
  expect(written()).toBe('opis');
});

test('another account sees its own draft only; the first one gets its text back', async () => {
  await open();
  await write('konto 1');
  // The account changes with the screen still open.
  setActiveGpsOwner(2);
  await leave();
  await open();
  expect(written()).toBe('');
  await write('konto 2');
  await leave();
  setActiveGpsOwner(1);
  await open();
  expect(written()).toBe('konto 1');
});

test.each(['{broken', 'null', '5', '{"message":5}', '{"message":"x","category":"X","withDiagnostics":true,"corrected":null,"savedAt":1}'])(
  'a damaged draft %s gives an empty form that works',
  async (raw) => {
    (await openFeedbackStorage())!.set('draft:1', raw);
    await open();
    expect(written()).toBe('');
    await write('nowy');
    await leave();
    await open();
    expect(written()).toBe('nowy');
  },
);

test.each(['saved as a report', 'cleared'])('the draft goes away when the text is %s', async (how) => {
  await open();
  await write('opis');
  await wait(DRAFT_SAVE_GAP_MS);
  expect(await draftKeys()).toEqual(['draft:1']);
  if (how === 'cleared') {
    await write('');
    await wait(DRAFT_SAVE_GAP_MS);
  } else {
    await press('feedback-send');
  }
  expect(await draftKeys()).toEqual([]);
  await leave();
  await open();
  expect(written()).toBe('');
});

test('a report that could not be saved leaves the draft', async () => {
  for (let i = 0; i < 20; i += 1) {
    await saveFeedback({ category: 'BUG', message: 'x', screen: 'settings', diagnostics: null }, 1);
  }
  await open();
  await write('dwudzieste pierwsze');
  await press('feedback-send');
  await leave();
  await open();
  expect(written()).toBe('dwudzieste pierwsze');
});

describe('with a refused report', () => {
  beforeEach(async () => {
    mockPost.mockImplementation(refuse(400));
    startFeedbackDelivery();
    await saveFeedback({ category: 'FEATURE', message: 'odrzucone', screen: 'settings', diagnostics: null }, 1);
    await wait();
    mockPost.mockImplementation(async (_url, body) => ({ data: { report_id: body.report_id } }));
  });

  test('a correction interrupted half-way goes on and replaces the refused one', async () => {
    await open();
    await press('feedback-correct');
    await write('poprawione');
    await leave();
    await open();
    expect(written()).toBe('poprawione');
    expect(find('feedback-refused')).toBeUndefined();
    expect(find('feedback-lines')).toBeUndefined();
    await press('feedback-send');
    expect(mockPost.mock.calls.at(-1)![1]).toMatchObject({ message: 'poprawione', category: 'FEATURE', diagnostics: null });
    expect(await getFeedbackReports()).toEqual([]);
  });

  test.each(['left', 'killed'])('sent, and the screen is %s before the list is read again: the text does not return', async (how) => {
    await open();
    await press('feedback-correct');
    await write('poprawione');
    const reading = jest.spyOn(feedbackQueue, 'getFeedbackReports').mockReturnValue(new Promise(() => undefined));
    await press('feedback-send');
    expect(mockPost.mock.calls.at(-1)![1]).toMatchObject({ message: 'poprawione' });
    expect(find('feedback-sent')).toBeUndefined(); // still waits for the list
    if (how === 'left') await leave();
    else {
      toBackground();
      kill();
    }
    reading.mockRestore();
    expect(await draftKeys()).toEqual([]);
    await open();
    expect(written()).toBe('');
    expect(find('feedback-refused')).toBeUndefined();
  });

  test('a draft of something else is not written over; the form says what to do first', async () => {
    await open();
    await write('co innego');
    await leave();
    await open();
    expect(written()).toBe('co innego');
    expect(text()).toContain('odrzucone');
    expect(find('feedback-correct')).toBeUndefined();
    expect(text()).toContain('najpierw wyślij albo wyczyść');
    await write('');
    expect(find('feedback-correct')).toBeDefined();
  });

  test('clearing the correction brings the refused report back', async () => {
    await open();
    await press('feedback-correct');
    await write('');
    expect(find('feedback-refused')).toBeDefined();
    await leave();
    await open();
    expect(find('feedback-correct')).toBeDefined();
  });
});

test('drafts of an account that has not come back for 30 days are deleted, newer ones and the own one stay', async () => {
  const old = { category: 'BUG', message: 'x', withDiagnostics: true, corrected: null, savedAt: Date.now() };
  const store = (await openFeedbackStorage())!;
  store.set('draft:1', JSON.stringify(old));
  store.set('draft:2', JSON.stringify(old));
  store.set('draft:3', JSON.stringify({ ...old, savedAt: Date.now() + 20 * 24 * 60 * 60_000 }));
  store.set('draft:4', '{broken');
  jest.setSystemTime(new Date('2027-01-20T12:00:00Z'));
  startFeedbackDelivery();
  await wait();
  expect((await draftKeys()).sort()).toEqual(['draft:1', 'draft:3']);
});

test.each([
  [429, 'Aplikacja wyśle je sama później.'],
  [503, 'Aplikacja wyśle je sama później.'],
  [undefined, 'Aplikacja wyśle je sama, gdy będzie połączenie.'],
])('not sent, status %s: says why it waits', async (status, said) => {
  mockPost.mockImplementation(refuse(status));
  startFeedbackDelivery();
  await open();
  await write('opis');
  await press('feedback-send');
  expect(find('feedback-saved')).toBeDefined();
  expect(text()).toContain(said);
});
