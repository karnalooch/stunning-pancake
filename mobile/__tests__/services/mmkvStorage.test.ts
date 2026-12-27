/** The adapter hands on what MMKV answers about a removal: it does not throw when it fails (#719). */
const mockRemove = jest.fn();
const mockEncrypt = jest.fn();
const mockCreate = jest.fn((_config?: object) => ({ remove: mockRemove, encrypt: mockEncrypt }));
jest.mock('react-native-mmkv', () => ({ createMMKV: (config?: object) => mockCreate(config) }));

import { createAppMmkv } from '../../src/services/mmkvStorage';

test.each([true, false])('delete answers %p, as MMKV did', (removed) => {
  mockRemove.mockReturnValue(removed);
  expect(createAppMmkv().delete('key')).toBe(removed);
  expect(mockRemove).toHaveBeenLastCalledWith('key');
});

test('the encryption type reaches MMKV: a store has to be opened the way it was made', () => {
  createAppMmkv({ id: 'x', encryptionKey: 'k', encryptionType: 'AES-256' });
  expect(mockCreate).toHaveBeenLastCalledWith({ id: 'x', encryptionKey: 'k', encryptionType: 'AES-256' });
  createAppMmkv({ id: 'x' }).encryptAes256('new');
  expect(mockEncrypt).toHaveBeenLastCalledWith('new', 'AES-256');
});
