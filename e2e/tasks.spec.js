import { test, expect } from '@playwright/test';

test.beforeEach(async ({ request }) => {
  const response = await request.get('/api/tasks');
  for (const task of await response.json()) await request.delete(`/api/tasks/${task.id}`);
});

test('add, filter, toggle, reload, and delete tasks through the real API', async ({ page }, testInfo) => {
  const browserErrors = [];
  page.on('pageerror', error => browserErrors.push(error.message));
  await page.goto('/');
  await expect(page.getByText('A fresh start.')).toBeVisible();
  await page.getByLabel('Task title').fill('Prepare submission');
  await page.getByLabel(/Task description/).fill('Check all features before submitting.');
  await page.getByRole('button', { name: 'Add task', exact: true }).click();
  await expect(page.getByText('Prepare submission', { exact: true })).toBeVisible();
  await page.getByLabel('Task title').fill('Review requirements');
  await page.getByRole('combobox', { name: 'Status' }).click();
  await page.getByRole('option', { name: 'Completed' }).click();
  await page.getByRole('button', { name: 'Add task', exact: true }).click();
  await expect(page.getByText('Review requirements', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^Pending/ }).click();
  await expect(page.getByText('Review requirements', { exact: true })).toHaveCount(0);
  await page.getByRole('checkbox', { name: 'Mark Prepare submission as completed' }).click();
  await expect(page.getByText('No pending tasks.')).toBeVisible();
  await page.getByRole('button', { name: /^Completed/ }).click();
  await expect(page.getByRole('checkbox')).toHaveCount(2);
  await page.getByRole('checkbox', { name: 'Mark Prepare submission as pending' }).click();
  await expect(page.getByText('Prepare submission', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: /^All/ }).click();
  await page.reload();
  await expect(page.getByRole('checkbox')).toHaveCount(2);
  await expect(page.getByText('Check all features before submitting.', { exact: true })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Mark Prepare submission as completed' })).toHaveAttribute('aria-checked', 'false');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('task-manager.png'), fullPage: true });
  await page.getByRole('button', { name: 'Delete Prepare submission' }).click();
  await page.getByRole('button', { name: 'Delete Review requirements' }).click();
  await expect(page.getByText('A fresh start.')).toBeVisible();
  expect(browserErrors).toEqual([]);
});

test('task names render safely as text and empty names are rejected', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByLabel('Task title')).toBeEnabled();
  await page.getByLabel('Task title').fill('   ');
  await page.getByRole('button', { name: 'Add task', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Enter a task title');
  const name = '<img src=x onerror=alert(1)>';
  await page.getByLabel('Task title').fill(name);
  await page.getByRole('button', { name: 'Add task', exact: true }).click();
  await expect(page.getByText(name, { exact: true })).toBeVisible();
  await expect(page.locator('.task-name img')).toHaveCount(0);
});

test('saves rich formatting, hides the description limit, and serves the favicon', async ({ page, request }) => {
  await page.goto('/');
  await page.getByLabel('Task title').fill('Formatted task');
  const editor = page.getByRole('textbox', { name: 'Task description' });
  await editor.fill('Important details');
  await editor.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
  await page.getByRole('button', { name: 'Bold', exact: true }).click();
  await page.getByRole('button', { name: 'Underline', exact: true }).click();
  await page.getByRole('button', { name: 'Bullet list', exact: true }).click();
  await expect(editor.locator('strong')).toHaveText('Important details');
  await expect(editor.locator('u')).toHaveText('Important details');
  await expect(editor.locator('ul li')).toHaveCount(1);
  await page.getByRole('button', { name: 'Add task', exact: true }).click();
  await expect(page.locator('.rich-description strong')).toHaveText('Important details');
  await expect(editor).toHaveText('');
  await page.reload();
  await expect(page.locator('.rich-description u')).toHaveText('Important details');
  await expect(page.locator('.rich-description ul li')).toHaveCount(1);
  await expect(page.getByText(/32,?767|2,?000 characters/)).toHaveCount(0);
  const favicon = await request.get('/favicon.svg');
  expect(favicon.ok()).toBeTruthy();
  expect(favicon.headers()['content-type']).toContain('image/svg+xml');
});
