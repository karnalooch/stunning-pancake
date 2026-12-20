import { expect, test, type Locator, type Page } from '@playwright/test';
import { login, mockBackend } from './helpers';

const LONG = [`${'A long reason. '.repeat(200)}${'x'.repeat(300)}`, 'The last one.'];

const json = (status: number, body: unknown) => ({
  status,
  contentType: 'application/json',
  body: JSON.stringify(body),
});

async function openUsers(page: Page, details: Record<string, string[]>) {
  const refusal = json(400, { ok: false, error: 'Validation failed', details });
  const rider = { id: 2, username: 'rider2', email: 'rider2@example.invalid', role: 'ATHLETE', is_active: true };
  await mockBackend(page);
  await page.route('**/api/users/all/**', (route) =>
    route.fulfill(json(200, { results: [rider], next_cursor: null, has_more: false })));
  await page.route('**/api/users/create/', (route) => route.fulfill(refusal));
  await page.route('**/api/users/2/update/', (route) => route.fulfill(refusal));
  await login(page);
  await page.goto('/#/owner/users');
}

async function refuseNewUser(page: Page, details: Record<string, string[]>) {
  await openUsers(page, details);
  await page.getByRole('button', { name: 'Create User' }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Username').fill('jan');
  await form.getByLabel('Email').fill('jan@example.invalid');
  await form.getByRole('textbox', { name: 'Password' }).fill('x');
  await form.getByRole('button', { name: 'Create User' }).click();
  await expect(form.getByRole('alert')).toBeVisible();
  return form;
}

/** Where each text is drawn, not only whether it is in the document. */
const places = (text: Locator, parts: string[]) =>
  text.evaluate((element, wanted) => {
    const node = element.firstChild as Text;
    return wanted.map((part) => {
      const range = document.createRange();
      const start = node.data.indexOf(part);
      range.setStart(node, start);
      range.setEnd(node, start + part.length);
      const { left, top, bottom } = range.getBoundingClientRect();
      return { left, top, bottom };
    });
  }, parts);

async function expectOwnLines(text: Locator, reasons: string[]) {
  const rows = await places(text, reasons);
  for (const [i, row] of rows.entries()) {
    expect(Math.abs(row.left - rows[0].left)).toBeLessThan(1);
    if (i > 0) expect(row.top).toBeGreaterThanOrEqual(rows[i - 1].bottom - 1);
  }
}

/** Is this part of the text inside the box that clips it? */
const isShown = async (text: Locator, part: string, clip: Locator) => {
  const [place] = await places(text, [part]);
  const box = (await clip.boundingBox())!;
  return place.top >= box.y - 1 && place.bottom <= box.y + box.height + 1;
};

/** The part of the element that is on the screen. */
async function onScreen(page: Page, over: Locator) {
  const box = (await over.boundingBox())!;
  const top = Math.max(box.y, 0);
  const bottom = Math.min(box.y + box.height, page.viewportSize()!.height);
  return { x: Math.round(box.x + box.width / 2), top, height: bottom - top };
}

/** What a person does to scroll, once; nothing here sets a position from code. */
const ways: Record<string, (page: Page, over: Locator, down: boolean) => Promise<void>> = {
  wheel: async (page, over, down) => {
    const { x, top, height } = await onScreen(page, over);
    await page.mouse.move(x, top + height / 2);
    await page.mouse.wheel(0, down ? 2000 : -2000);
  },
  touch: async (page, over, down) => {
    const { x, top, height } = await onScreen(page, over);
    const [from, to] = down ? [0.85, 0.15] : [0.15, 0.85];
    const at = (share: number) => [{ x, y: Math.round(top + height * share) }];
    const session = await page.context().newCDPSession(page);
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(from) });
    for (let step = 1; step <= 8; step += 1) {
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: at(from + ((to - from) * step) / 8),
      });
    }
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await session.detach();
  },
  keyboard: async (page, _over, down) => page.keyboard.press(down ? 'End' : 'Home'),
};

/** Repeats the movement, as a person does, until the wanted place is reached. */
const scrollUntil = (scroll: () => Promise<void>, reached: () => Promise<boolean>, way: string) =>
  expect(async () => {
    if (!(await reached())) await scroll();
    expect(await reached(), way).toBe(true);
  }).toPass({ timeout: 20_000, intervals: [50] });

test('each reason starts on its own line, in the window, above its button', async ({ page }) => {
  const form = await refuseNewUser(page, { email: ['Taken.'], password: ['Too short.', 'Too common.'] });
  const alert = form.getByRole('alert');
  await expectOwnLines(alert.locator('.mantine-Alert-message'), [
    'email: Taken.', 'password: Too short.', 'password: Too common.',
  ]);
  const button = (await form.getByRole('button', { name: 'Create User' }).boundingBox())!;
  const box = (await alert.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(button.y);

  await expect(page.locator('.mantine-Notification-root')).toHaveCount(0);
  await expect(form.getByLabel('Username')).toHaveValue('jan');
  await expect(form.getByLabel('Email')).toHaveValue('jan@example.invalid');
  await expect(form.getByRole('textbox', { name: 'Password' })).toHaveValue('x');
});

for (const [way, scroll] of Object.entries(ways)) {
  for (const zoomed of [false, true]) {
    test(`a long reason in a window is read whole with ${way}${zoomed ? ' at 200 %' : ''}`, async ({ page, hasTouch }) => {
      test.skip(way === 'touch' && !hasTouch, 'no touch screen');
      const form = await refuseNewUser(page, { password: LONG });
      if (zoomed) {
        // A page at 200 % has half of the place in both directions.
        const { width, height } = page.viewportSize()!;
        await page.setViewportSize({
          width: Math.max(320, Math.floor(width / 2)),
          height: Math.floor(height / 2),
        });
      }
      const alert = form.getByRole('alert');
      const text = alert.locator('.mantine-Alert-message');
      await expect(alert).toBeFocused();

      await scrollUntil(
        () => scroll(page, form, false),
        () => form.evaluate((node) => node.scrollTop === 0),
        `${way} up`,
      );
      await expect(form.getByLabel('Username')).toBeInViewport();
      expect(await isShown(text, 'The last one.', form)).toBe(false);

      await scrollUntil(
        () => scroll(page, form, true),
        () => form.evaluate((node) => node.scrollTop + node.clientHeight >= node.scrollHeight - 1),
        `${way} down`,
      );
      expect(await isShown(text, 'The last one.', form)).toBe(true);
      await expect(form.getByRole('button', { name: 'Create User' })).toBeInViewport({ ratio: 0.99 });

      expect(await form.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
      await page.keyboard.press('Tab');
      await expect(form.getByRole('button', { name: 'Create User' })).toBeFocused();
    });
  }
}

test('a long reason in the panel of an edited user is read whole', async ({ page }) => {
  await openUsers(page, { password: LONG });
  await page.locator('button:has(.lucide-eye)').first().evaluate((node: HTMLElement) => node.click());
  const form = page.getByRole('dialog');
  await form.getByRole('button', { name: /save/i }).click();
  const alert = form.getByRole('alert');
  await expect(alert).toBeFocused();
  await scrollUntil(
    () => ways.wheel(page, form, true),
    () => isShown(alert.locator('.mantine-Alert-message'), 'The last one.', form),
    'wheel down',
  );
});

test('a refusal outside a window stays, and a long one scrolls', async ({ page, hasTouch }) => {
  const reasons = [`A long reason. ${'And more of it. '.repeat(30)}`, 'The last one.'];
  await openUsers(page, { is_active: ['No.'], role: reasons });
  await page.locator('tbody button:has(.lucide-lock)').first().evaluate((node: HTMLElement) => node.click());
  const notification = page.locator('.mantine-Notification-root');
  await expect(notification).toBeVisible();
  // The notification slides in; measure it at rest.
  await notification.evaluate((node) => Promise.all(node.getAnimations().map((a) => a.finished)));
  const text = notification.getByRole('group');
  await expectOwnLines(text, ['is_active: No.', 'role: A long reason.', 'role: The last one.']);

  const [outer, head, body] = await Promise.all(
    [notification, notification.locator('.mantine-Notification-title'), text].map(
      async (part) => (await part.boundingBox())!,
    ),
  );
  expect(head.y).toBeGreaterThanOrEqual(outer.y);
  expect(body.y).toBeGreaterThanOrEqual(head.y + head.height);
  expect(body.y + body.height).toBeLessThanOrEqual(outer.y + outer.height);

  for (const [way, scroll] of Object.entries(ways)) {
    if (way === 'keyboard') await text.focus();
    if (way === 'touch' && !hasTouch) continue;
    await scrollUntil(() => scroll(page, text, true), () => isShown(text, 'The last one.', text), `${way} down`);
    await scrollUntil(() => scroll(page, text, false), () => isShown(text, 'is_active: No.', text), `${way} up`);
  }

  await page.waitForTimeout(5000); // others go away after 4 seconds
  await notification.getByRole('button', { name: 'Close' }).click();
  await expect(notification).toHaveCount(0);
});
