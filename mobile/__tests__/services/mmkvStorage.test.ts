/** The adapter hands on what MMKV answers about a removal: it does not throw when it fails (#719). */
const mockRemove = jest.fn();
jest.mock('react-native-mmkv', () => ({ createMMKV: () => ({ remove: mockRemove }) }));

import { createAppMmkv } from '../../src/services/mmkvStorage';

test.each([true, false])('delete answers %p, as MMKV did', (removed) => {
  mockRemove.mockReturnValue(removed);
  expect(createAppMmkv().delete('key')).toBe(removed);
  expect(mockRemove).toHaveBeenLastCalledWith('key');
});
