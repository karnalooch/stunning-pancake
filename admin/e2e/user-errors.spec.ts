import { expect, test, type Page } from '@playwright/test';
import { login, mockBackend } from './helpers';

async function refuseNewUser(page: Page, details: Record<string, string[]>) {
  await mockBackend(page);
  await page.route('**/api/users/create/', (route) =>
    route.fulfill({
      status: 400,
      contentType: 'application/json',
      body: JSON.stringify({ ok: false, error: 'Validation failed', details }),
    }),
  );
  await login(page);
  await page.goto('/#/owner/users');
  await page.getByRole('button', { name: 'Create User' }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Username').fill('jan');
  await form.getByLabel('Email').fill('jan@example.invalid');
  await form.getByRole('textbox', { name: 'Password' }).fill('x');
  await form.getByRole('button', { name: 'Create User' }).click();
  const notification = page.locator('.mantine-Notification-root');
  await expect(notification).toBeVisible();
  // The notification slides in; measure it at rest.
  await notification.evaluate((node) => Promise.all(node.getAnimations().map((a) => a.finished)));
  return notification;
}

/** Where each text is drawn, not only whether it is in the document. */
const places = (description: Element, texts: string[]) => {
  const node = description.firstChild as Text;
  return texts.map((text) => {
    const range = document.createRange();
    const start = node.data.indexOf(text);
    range.setStart(node, start);
    range.setEnd(node, start + text.length);
    const { left, top, bottom } = range.getBoundingClientRect();
    return { left, top, bottom };
  });
};

test('each reason of a refusal starts on its own line', async ({ page }) => {
  const notification = await refuseNewUser(page, { email: ['Taken.'], password: ['Too short.', 'Too common.'] });
  const description = notification.locator('.mantine-Notification-description');
  const rows = await description.evaluate(places, ['email: Taken.', 'password: Too short.', 'password: Too common.']);
  for (const [i, row] of rows.entries()) {
    expect(Math.abs(row.left - rows[0].left)).toBeLessThan(1);
    if (i > 0) expect(row.top).toBeGreaterThanOrEqual(rows[i - 1].bottom - 1);
  }
});

test('a long reason scrolls below its title and field name', async ({ page }) => {
  const notification = await refuseNewUser(page, {
    password: [`${'A long reason. '.repeat(60)}${'x'.repeat(300)}`, 'The last one.'],
  });
  const title = notification.locator('.mantine-Notification-title');
  const description = notification.locator('.mantine-Notification-description');
  const [outer, head, text] = await Promise.all(
    [notification, title, description].map(async (part) => (await part.boundingBox())!),
  );
  expect(head.y).toBeGreaterThanOrEqual(outer.y);
  expect(text.y).toBeGreaterThanOrEqual(head.y + head.height);
  expect(text.y + text.height).toBeLessThanOrEqual(outer.y + outer.height);

  const [field] = await description.evaluate(places, ['password:']);
  expect(field.top).toBeGreaterThanOrEqual(text.y - 1);

  const last = await description.evaluate((node) => {
    const fits = node.scrollWidth <= node.clientWidth;
    const scrolls = node.scrollHeight > node.clientHeight;
    node.scrollTop = node.scrollHeight;
    return { fits, scrolls };
  });
  expect(last).toEqual({ fits: true, scrolls: true });
  const [end] = await description.evaluate(places, ['The last one.']);
  expect(end.bottom).toBeLessThanOrEqual(text.y + text.height + 1);
});
