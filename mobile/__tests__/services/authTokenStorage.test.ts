import * as SecureStore from 'expo-secure-store';
import { authTokenStorage } from '../../src/services/authTokenStorage';

describe('authTokenStorage', () => {
  beforeEach(() => {
    authTokenStorage.__resetForTests();
  });

  test('stores and retrieves access/refresh tokens', async () => {
    await authTokenStorage.setTokens('access-1', 'refresh-1');
    await expect(authTokenStorage.getAccessToken()).resolves.toBe('access-1');
    await expect(authTokenStorage.getRefreshToken()).resolves.toBe('refresh-1');
  });

  test('clearTokens removes both keys', async () => {
    await authTokenStorage.setTokens('access-1', 'refresh-1');
    await authTokenStorage.clearTokens();
    await expect(authTokenStorage.getAccessToken()).resolves.toBeNull();
    await expect(authTokenStorage.getRefreshToken()).resolves.toBeNull();
  });

  test('renewed tokens keep the account, a new sign-in and a sign-out forget it', async () => {
    await authTokenStorage.setTokens('access-1', 'refresh-1');
    await expect(authTokenStorage.getAccountId()).resolves.toBeNull();
    await authTokenStorage.setAccountId(1);
    await authTokenStorage.replaceTokens('access-2', 'refresh-2');
    await expect(authTokenStorage.getAccountId()).resolves.toBe(1);
    await expect(authTokenStorage.getRefreshToken()).resolves.toBe('refresh-2');
    await authTokenStorage.setTokens('access-3', 'refresh-3');
    await expect(authTokenStorage.getAccountId()).resolves.toBeNull();
    await authTokenStorage.setAccountId(2);
    await authTokenStorage.clearTokens();
    await authTokenStorage.replaceTokens('access-4', null);
    await expect(authTokenStorage.getAccountId()).resolves.toBeNull();
  });

  test('killed after any keystore write, the account is never paired with tokens of another one', async () => {
    const store = jest.mocked(SecureStore);
    const keystore = new Map<string, string>();
    let left = Infinity;
    const write = (apply: () => void) => {
      if (left <= 0) throw new Error('killed');
      left -= 1;
      apply();
    };
    store.isAvailableAsync.mockResolvedValue(true);
    store.getItemAsync.mockImplementation(async (k) => keystore.get(k) ?? null);
    store.setItemAsync.mockImplementation(async (k, v) => write(() => keystore.set(k, v)));
    store.deleteItemAsync.mockImplementation(async (k) => write(() => keystore.delete(k)));
    const operations = [
      async () => {
        await authTokenStorage.setTokens('of-2', 'of-2');
        await authTokenStorage.setAccountId(2);
      },
      () => authTokenStorage.clearTokens(),
    ];
    try {
      for (const run of operations) {
        for (let survive = 0; survive < 6; survive += 1) {
          left = Infinity;
          authTokenStorage.__resetForTests({ memoryFallback: false });
          await authTokenStorage.setTokens('of-1', 'of-1');
          await authTokenStorage.setAccountId(1);
          left = survive;
          await run().catch(() => undefined);
          const account = await authTokenStorage.getAccountId();
          const tokens = [
            await authTokenStorage.getAccessToken(),
            await authTokenStorage.getRefreshToken(),
          ].filter(Boolean);
          if (account != null) expect(new Set(tokens)).toEqual(new Set([`of-${account}`]));
        }
      }
    } finally {
      store.isAvailableAsync.mockResolvedValue(false);
      store.getItemAsync.mockResolvedValue(null);
      store.setItemAsync.mockResolvedValue(undefined);
      store.deleteItemAsync.mockResolvedValue(undefined);
    }
  });
});
