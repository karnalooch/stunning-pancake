/** The question about notifications at START, and the notification itself in the patch. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { askForRideNotification, NOTIFICATION_ANSWER_WAIT_MS } from '../../src/services/rideNotificationPermission';

const mockGet = jest.fn();
const mockRequest = jest.fn();
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: () => mockGet(),
  requestPermissionsAsync: () => mockRequest(),
}));

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});

test('asks only when not granted and the phone still lets it ask', async () => {
  mockGet.mockResolvedValue({ status: 'denied', canAskAgain: true });
  await askForRideNotification();
  expect(mockRequest).toHaveBeenCalledTimes(1);
  for (const answer of [{ status: 'granted', canAskAgain: true }, { status: 'denied', canAskAgain: false }]) {
    mockGet.mockResolvedValue(answer);
    await askForRideNotification();
  }
  expect(mockRequest).toHaveBeenCalledTimes(1);
});

test('a fault of the question does not reach the start of the ride', async () => {
  mockGet.mockRejectedValue(new Error('no module'));
  await expect(askForRideNotification()).resolves.toBeUndefined();
});

test('a question left without an answer lets the ride start after a while', async () => {
  jest.useFakeTimers();
  mockGet.mockResolvedValue({ status: 'denied', canAskAgain: true });
  mockRequest.mockReturnValue(new Promise(() => undefined));
  const done = jest.fn();
  void askForRideNotification().then(done);
  await jest.advanceTimersByTimeAsync(NOTIFICATION_ANSWER_WAIT_MS - 1);
  expect(done).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(1);
  expect(done).toHaveBeenCalled();
  jest.useRealTimers();
});

test('the patched service makes a new, silent channel shown on the lock screen', () => {
  const patch = readFileSync(join(__dirname, '../../../patches/expo-location@55.1.15.patch'), 'utf8');
  const added = patch.split('\n').filter((line) => line.startsWith('+')).join('\n');
  // Still ends with ":<task>": the ride-notification module finds the notification by it.
  expect(added).toContain('extras.getString("appId") + ".ride:" + extras.getString("taskName")');
  expect(added).toContain('NotificationManager.IMPORTANCE_DEFAULT');
  expect(added).toContain('channel.setSound(null, null)');
  expect(added).toContain('channel.enableVibration(false)');
  expect(added).toContain('.setVisibility(Notification.VISIBILITY_PUBLIC)');
  expect(added).toContain('deleteNotificationChannel(id)');
  // Any fault of the cleaning up, not only a refusal: the GPS service goes on.
  expect(added).toContain('catch (e: Exception)');
  expect(added).not.toContain('catch (e: SecurityException)');
});
