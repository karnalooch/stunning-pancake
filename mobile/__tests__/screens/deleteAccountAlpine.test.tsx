/** Asking for the account to be deleted: only after a question, and it can be withdrawn. */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('react-native-safe-area-context', () =>
  jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../../src/hooks/useMotionPolicy', () => ({ useMotionPolicy: () => ({ allowSpriteAnim: false }) }));
const mockGet = jest.fn();
const mockAsk = jest.fn();
const mockWithdraw = jest.fn();
jest.mock('../../src/services/accountApi', () => ({
  AccountService: {
    getDeletionRequest: () => mockGet(),
    requestDeletion: () => mockAsk(),
    withdrawDeletion: () => mockWithdraw(),
  },
}));

import { DeleteAccountAlpine } from '../../src/screens/alpine/DeleteAccountAlpine';
import { NetworkAppError } from '../../src/services/appError';

const WHEN = '2026-12-30T10:00:00+00:00';
let tree: TestRenderer.ReactTestRenderer;
const show = (isRecording = false) =>
  act(async () => {
    tree = TestRenderer.create(<DeleteAccountAlpine isRecording={isRecording} onBack={() => undefined} />);
  });
const find = (testID: string) => tree.root.findAllByProps({ testID })[0];
const press = (testID: string) => act(async () => void find(testID)!.props.onPress());

beforeEach(() => {
  mockGet.mockReset().mockResolvedValue(null);
  mockAsk.mockReset().mockResolvedValue(WHEN);
  mockWithdraw.mockReset().mockResolvedValue(null);
});
afterEach(() => act(() => tree.unmount()));

test('asked for after the question, then withdrawn', async () => {
  await show();
  await press('deletion-ask');
  await press('deletion-cancel');
  expect(find('deletion-sheet')).toBeUndefined();
  expect(mockAsk).not.toHaveBeenCalled();
  await press('deletion-ask');
  await press('deletion-confirm');
  expect(mockAsk).toHaveBeenCalledTimes(1);
  expect(find('deletion-standing')).toBeDefined();
  expect(find('deletion-ask')).toBeUndefined();
  await press('deletion-withdraw');
  expect(mockWithdraw).toHaveBeenCalledTimes(1);
  expect(find('deletion-withdrawn')).toBeDefined();
  expect(find('deletion-ask')).toBeDefined();
});

test('a request made before is shown', async () => {
  mockGet.mockResolvedValue(WHEN);
  await show();
  expect(find('deletion-standing')).toBeDefined();
  expect(find('deletion-withdraw')).toBeDefined();
});

test('while it is not known if there is a request, none can be made', async () => {
  mockGet.mockRejectedValueOnce(new NetworkAppError('x'));
  await show();
  expect(find('deletion-error')).toBeDefined();
  expect(find('deletion-ask')).toBeUndefined();
  await press('deletion-retry');
  expect(find('deletion-ask')).toBeDefined();
});

test('a request that failed is not shown as made', async () => {
  mockAsk.mockRejectedValue(new NetworkAppError('x', { status: 500 }));
  await show();
  await press('deletion-ask');
  await press('deletion-confirm');
  expect(find('account-problem-failed')).toBeDefined();
  expect(find('deletion-standing')).toBeUndefined();
});

test('not during a ride', async () => {
  await show(true);
  expect(find('deletion-during-ride')).toBeDefined();
  expect(mockGet).not.toHaveBeenCalled();
});
