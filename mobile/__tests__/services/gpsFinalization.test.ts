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
