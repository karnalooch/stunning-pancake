import { AppState } from 'react-native';
import { NetworkAppError } from '../../src/services/appError';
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

  describe('a ride without points (#443)', () => {
    const refused = () => new NetworkAppError('x', { status: 409 });
    const run = (postFinalize: jest.Mock, hasNoPoints: (() => boolean) | undefined, tries = 2) =>
      finalizeActivityWithRetry(42, 0, tries, {
        postFinalize, hasNoPoints, capture: jest.fn(), sleep: async () => undefined, endTime: 'T',
      });
    const said = (post: jest.Mock) => post.mock.calls.map(([, body]) => body.no_points);

    test('said only after the server refused, at once and within the same try', async () => {
      const post = jest.fn().mockRejectedValueOnce(refused()).mockResolvedValueOnce({});
      await expect(run(post, () => true, 1)).resolves.toBe(true);
      expect(post.mock.calls).toEqual([
        [42, { end_time: 'T', distance: 0 }],
        [42, { end_time: 'T', distance: 0, no_points: true }],
      ]);
    });

    test('never said when there may be points, or when the server did not refuse', async () => {
      const post = jest.fn().mockRejectedValue(refused());
      await expect(run(post, () => false)).resolves.toBe(false);
      await expect(run(post, undefined)).resolves.toBe(false);
      const down = jest.fn().mockRejectedValue(new NetworkAppError('x', { status: 503 }));
      await expect(run(down, () => true)).resolves.toBe(false);
      expect([said(post), said(down)]).toEqual([Array(4).fill(undefined), Array(2).fill(undefined)]);
    });

    test('an older server does not know it: the tries end as before', async () => {
      const post = jest.fn().mockRejectedValue(refused());
      await expect(run(post, () => true)).resolves.toBe(false);
      expect(said(post)).toEqual([undefined, true, true]);
    });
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
