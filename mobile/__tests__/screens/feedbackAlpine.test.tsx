/** "Send feedback" (#557): the rider sees what goes, can switch it off, and learns what happened to it. */
import React from 'react';
import { AccessibilityInfo } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('react-native-safe-area-context', () =>
  jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../../src/hooks/useMotionPolicy', () => ({ useMotionPolicy: () => ({ allowSpriteAnim: false }) }));
const mockData = { app_version: '0.3.14', pending_points: 3 };
jest.mock('../../src/services/feedbackDiagnostics', () => ({ collectDiagnostics: async () => mockData }));
const mockSave = jest.fn();
const mockDelete = jest.fn();
let mockReports: unknown[] = [];
let mockChanged = () => undefined as void;
jest.mock('../../src/services/feedbackQueue', () => ({
  FEEDBACK_MAX_LENGTH: 4000,
  saveFeedback: (...args: unknown[]) => mockSave(...args),
  deleteFeedback: async (id: string) => mockDelete(id),
  getFeedbackReports: async () => mockReports,
  isFeedbackHeldByServer: () => false,
  subscribeFeedback: (cb: () => void) => {
    mockChanged = cb;
    return () => undefined;
  },
}));

import { FeedbackAlpine } from '../../src/screens/alpine/FeedbackAlpine';
import { setActiveGpsOwner } from '../../src/services/gpsOwner';

let tree: TestRenderer.ReactTestRenderer;
const noop = () => undefined;
const settle = () =>
  act(async () => {
    for (let i = 0; i < 5; i += 1) await new Promise((r) => setImmediate(r));
  });
const show = async (props: Partial<React.ComponentProps<typeof FeedbackAlpine>> = {}) => {
  await act(async () => {
    tree = TestRenderer.create(<FeedbackAlpine from="settings" isRecording={false} onBack={noop} {...props} />);
  });
  await settle();
};
const text = () =>
  tree.root.findAllByType('Text' as never).map((n) => [n.props.children].flat().join('')).join('|');
const find = (testID: string) => tree.root.findAllByProps({ testID })[0];
const press = async (testID: string) => {
  await act(async () => void find(testID)!.props.onPress());
  await settle();
};
const write = (value: string) => act(async () => void find('feedback-message')!.props.onChangeText(value));
const report = (id: string, state: string) => ({ id, state, message: `tekst ${id}`, category: 'FEATURE', diagnostics: mockData as object | null });
let announce: jest.SpyInstance;

beforeEach(() => {
  mockReports = [];
  mockDelete.mockReset();
  mockSave.mockReset().mockImplementation(async () => {
    mockReports = [report('a', 'waiting')];
    return { id: 'a' };
  });
  announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(noop);
  setActiveGpsOwner(1);
});
afterEach(async () => {
  await act(async () => tree.unmount());
  announce.mockRestore();
});

test('sends what is written and shown, for the account that opened the form', async () => {
  await show();
  expect(text()).toContain(
    'Zgłoszenie zobaczą właściciel platformy oraz administratorzy i moderatorzy organizacji. Kopia bez nazwy konta może trafić do naszego prywatnego repozytorium na GitHubie. Nie wpisuj haseł, nazwisk ani adresów.',
  );
  expect(text()).toContain('Wersja aplikacji: 0.3.14|Punkty czekające na wysłanie: 3');
  await act(async () => void tree.root.findAll((n) => n.props.accessibilityLabel === 'Pomysł' && n.props.onPress)[0]!.props.onPress());
  await write('Dodaj mapę');
  await press('feedback-send');
  expect(mockSave).toHaveBeenCalledWith(
    { category: 'FEATURE', message: 'Dodaj mapę', screen: 'settings', diagnostics: mockData },
    1,
  );
  expect(find('feedback-saved')).toBeDefined();
  expect(announce).toHaveBeenLastCalledWith(expect.stringContaining('jest w telefonie'));
  mockReports = [];
  await act(async () => mockChanged());
  await settle();
  expect(find('feedback-sent')).toBeDefined();
  expect(announce).toHaveBeenLastCalledWith(expect.stringContaining('Zgłoszenie wysłane'));
});

test('diagnostics switched off: not shown and not sent', async () => {
  await show({ from: 'ride_summary' });
  await press('feedback-diagnostics');
  expect(find('feedback-lines')).toBeUndefined();
  await write('x');
  await press('feedback-send');
  expect(mockSave.mock.calls[0][0]).toEqual({ category: 'BUG', message: 'x', screen: 'ride_summary', diagnostics: null });
});

test('an empty text is not sent; the field has the limit', async () => {
  await show();
  expect(find('feedback-message')!.props.maxLength).toBe(4000);
  await write('   ');
  await press('feedback-send');
  expect(mockSave).not.toHaveBeenCalled();
  expect(text()).toContain('Napisz, o co chodzi.');
});

test.each([['failed', 'Nie udało się zapisać'], ['full', 'Za dużo zgłoszeń']])('%s: says so and keeps the text', async (answer, said) => {
  mockSave.mockResolvedValue(answer);
  await show();
  await write('opis');
  await press('feedback-send');
  expect(text()).toContain(said);
  expect(find('feedback-message')!.props.value).toBe('opis');
});

test('a refused report can be corrected; the old one goes only when the new one is saved', async () => {
  mockReports = [report('r', 'refused'), report('w', 'waiting')];
  await show();
  expect(text()).toContain('Zgłoszenia, które czekają na wysłanie: 1');
  await press('feedback-correct');
  expect(find('feedback-message')!.props.value).toBe('tekst r');
  expect(mockDelete).not.toHaveBeenCalled();
  await press('feedback-send');
  expect(mockSave.mock.calls[0][0]).toMatchObject({ category: 'FEATURE', message: 'tekst r' });
  expect(mockDelete).toHaveBeenCalledWith('r');
});

test.each([
  ['off', null],
  ['on', mockData],
])('correcting brings back the data switch as it was: %s', async (_name, diagnostics) => {
  mockReports = [{ ...report('r', 'refused'), diagnostics }];
  await show();
  await press('feedback-correct');
  expect(find('feedback-lines') === undefined).toBe(diagnostics === null);
  await press('feedback-send');
  expect(mockSave.mock.calls[0][0].diagnostics).toEqual(diagnostics);
});

test('a refused report can be deleted', async () => {
  mockReports = [report('r', 'refused')];
  await show();
  await press('feedback-delete');
  expect(mockDelete).toHaveBeenCalledWith('r');
});

test('during a ride there is no form', async () => {
  await show({ isRecording: true });
  expect(find('feedback-during-ride')).toBeDefined();
  expect(find('feedback-message')).toBeUndefined();
  expect(find('feedback-send')).toBeUndefined();
});
