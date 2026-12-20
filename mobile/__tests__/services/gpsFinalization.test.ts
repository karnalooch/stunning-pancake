import { AppState } from 'react-native';
import { finalizeActivityWithRetry } from '../../src/services/gpsFinalization';

describe('finalizeActivityWithRetry', () => {
  test('returns true only after the server accepts finalization', async () => {
    const postFinalize = jest
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({});
    const capture = jest.fn();
    const sleep = jest.fn().mockResolvedValue(undefined);

    await expect(
      finalizeActivityWithRetry(42, 1234, 5, { postFinalize, capture, sleep }),
    ).resolves.toBe(true);

    expect(postFinalize).toHaveBeenCalledTimes(2);
    expect(capture).not.toHaveBeenCalled();
  });

  test('sends the ride time and the climb only when they are known', async () => {
    const postFinalize = jest.fn().mockResolvedValue({});
    const deps = { postFinalize, capture: jest.fn(), endTime: 'T' };
    await finalizeActivityWithRetry(42, 1234, 1, { ...deps, rideSeconds: 0, elevationGainM: 0 });
    await finalizeActivityWithRetry(42, 1234, 1, deps);
    expect(postFinalize.mock.calls).toEqual([
      [42, { end_time: 'T', distance: 1234, ride_seconds: 0, elevation_gain_m: 0 }],
      [42, { end_time: 'T', distance: 1234 }],
    ]);
  });

  test('the phone is locked while a retry waits: it ends, and the ride stays queued (#650)', async () => {
    const postFinalize = jest.fn().mockRejectedValue(new Error('offline'));
    const capture = jest.fn();
    let leave!: (state: string) => void;
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, cb: typeof leave) => {
      leave = cb;
      return { remove: () => undefined };
    }) as never);
    const ending = finalizeActivityWithRetry(42, 1234, 5, { postFinalize, capture });
    await new Promise((resolve) => setImmediate(resolve));
    leave('background');
    await expect(ending).resolves.toBe(false);
    expect(postFinalize).toHaveBeenCalledTimes(1);
    expect(capture).not.toHaveBeenCalled();
  });

  test('returns false and captures when every retry fails', async () => {
    const postFinalize = jest.fn().mockRejectedValue(new Error('still offline'));
    const capture = jest.fn();
    const sleep = jest.fn().mockResolvedValue(undefined);

    await expect(
      finalizeActivityWithRetry(42, 1234, 3, { postFinalize, capture, sleep }),
    ).resolves.toBe(false);

    expect(postFinalize).toHaveBeenCalledTimes(3);
    expect(capture).toHaveBeenCalledWith(expect.any(Error), 'GPS_FINALIZE_FAILED');
  });
});
