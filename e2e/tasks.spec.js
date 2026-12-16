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
  await page.getByRole('combobox', { name: 'Status', exact: true }).click();
  await page.getByRole('option', { name: 'Completed' }).click();
  await page.getByRole('button', { name: 'Add task', exact: true }).click();
  await expect(page.getByText('Review requirements', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^Pending/ }).click();
  await expect(page.getByText('Review requirements', { exact: true })).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Status for Prepare submission' }).click();
  await page.getByRole('option', { name: 'Completed' }).click();
  await expect(page.getByText('No pending tasks.')).toBeVisible();
  await page.getByRole('button', { name: /^Completed/ }).click();
  await expect(page.locator('.task-row')).toHaveCount(2);
  await expect(page.getByLabel('Task number 1', { exact: true })).toHaveText('1');
  await expect(page.getByLabel('Task number 2', { exact: true })).toHaveText('2');
  await page.getByRole('combobox', { name: 'Status for Prepare submission' }).click();
  await page.getByRole('option', { name: 'Pending', exact: true }).click();
  await expect(page.getByText('Prepare submission', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: /^All/ }).click();
  await page.reload();
  await expect(page.locator('.task-row')).toHaveCount(2);
  await expect(page.getByLabel('Task number 1', { exact: true })).toHaveText('1');
  await expect(page.getByLabel('Task number 2', { exact: true })).toHaveText('2');
  await expect(page.getByText('Check all features before submitting.', { exact: true })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Status for Prepare submission' })).toHaveText('Pending');
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('task-manager.png'), fullPage: true });
  await page.getByRole('button', { name: 'Delete Prepare submission' }).click();
  await page.getByRole('dialog', { name: 'Delete task', exact: true }).getByRole('button', { name: 'Delete task', exact: true }).click();
  await expect(page.getByText('Prepare submission', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Delete Review requirements' }).click();
  await page.getByRole('dialog', { name: 'Delete task', exact: true }).getByRole('button', { name: 'Delete task', exact: true }).click();
  await expect(page.getByText('A fresh start.')).toBeVisible();
  expect(browserErrors).toEqual([]);
});

test('task names render safely as text and empty names are rejected', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByLabel('Task title')).toBeEnabled();
  await page.getByRole('button', { name: 'Add task', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Task title is required.');
  await expect(page.getByLabel('Task title')).toHaveAttribute('aria-invalid', 'true');
  await page.getByLabel('Task title').fill('   ');
  await page.getByRole('button', { name: 'Add task', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Task title is required.');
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
  await page.getByRole('button', { name: 'View details for Formatted task' }).click();
  await expect(page.locator('.rich-description strong')).toHaveText('Important details');
  await page.getByRole('button', { name: 'Close task details' }).click();
  await expect(editor).toHaveText('');
  await page.reload();
  await page.getByRole('button', { name: 'View details for Formatted task' }).click();
  await expect(page.locator('.rich-description u')).toHaveText('Important details');
  await expect(page.locator('.rich-description ul li')).toHaveCount(1);
  await expect(page.getByText(/32,?767|2,?000 characters/)).toHaveCount(0);
  const favicon = await request.get('/favicon.svg');
  expect(favicon.ok()).toBeTruthy();
  expect(favicon.headers()['content-type']).toContain('image/svg+xml');
});

test('maximum-length descriptions stay compact with a scrollable details dialog', async ({ page, request }, testInfo) => {
  const description = 'Long description. '.repeat(2000).slice(0, 32767);
  const created = await request.post('/api/tasks', { data: { name: 'Detailed task', description, descriptionHtml: `<p><strong>${description}</strong></p>` } });
  expect(created.status()).toBe(201);
  await page.goto('/');
  const row = page.getByRole('list', { name: 'All tasks' }).locator('.task-row');
  await expect(row).toHaveCount(1);
  // Mobile rows include priority metadata and edit controls in a second line.
  expect((await row.boundingBox()).height).toBeLessThan(testInfo.project.name === 'mobile' ? 280 : 220);
  expect((await page.locator('.task-preview').textContent()).length).toBeLessThanOrEqual(221);
  const trigger = page.getByRole('button', { name: 'View details for Detailed task' });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Detailed task' });
  await expect(dialog).toBeVisible();
  const body = page.getByRole('region', { name: 'Full task description' });
  await expect(body.locator('strong')).toHaveText(description);
  expect(await body.evaluate(element => element.scrollHeight > element.clientHeight)).toBe(true);
  const bounds = await dialog.boundingBox();
  expect(bounds.height).toBeLessThan(page.viewportSize().height);
  expect(bounds.width).toBeLessThan(page.viewportSize().width);
  await page.screenshot({ path: testInfo.outputPath('long-description-details.png') });
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await trigger.click();
  await page.getByRole('button', { name: 'Close task details' }).click();
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('inline status dropdown moves tasks between Pending and Completed', async ({ page, request }) => {
  await request.post('/api/tasks', { data: { name: 'Change my status' } });
  await page.goto('/');
  await page.getByRole('button', { name: /^Pending/ }).click();
  await page.getByRole('combobox', { name: 'Status for Change my status' }).click();
  const option = page.getByRole('option', { name: 'Completed' });
  await expect(option).toBeVisible();
  const bounds = await option.boundingBox();
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(page.viewportSize().height);
  await option.click();
  await expect(page.getByText('No pending tasks.')).toBeVisible();
  await page.getByRole('button', { name: /^Completed/ }).click();
  await expect(page.getByText('Change my status', { exact: true })).toBeVisible();
  await page.getByRole('combobox', { name: 'Status for Change my status' }).click();
  await page.getByRole('option', { name: 'Pending' }).click();
  await expect(page.getByText('No completed tasks.')).toBeVisible();
  await page.getByRole('button', { name: /^Pending/ }).click();
  await expect(page.getByText('Change my status', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('combobox', { name: 'Status for Change my status' })).toHaveText('Pending');
});


test('loads task pages while scrolling and keeps numbering continuous', async ({ page, request }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile', 'Desktop exercises the larger data set; mobile covers core task actions.');
  for (let index = 1; index <= 31; index += 1) {
    const response = await request.post('/api/tasks', {
      data: { name: `Paged task ${index}`, status: index % 2 ? 'Pending' : 'Completed' },
    });
    expect(response.status()).toBe(201);
  }
  const pages = [];
  page.on('response', response => {
    if (response.url().includes('/api/tasks?') && response.request().method() === 'GET') pages.push(response);
  });
  await page.goto('/');
  await expect(page.getByText('Paged task 31', { exact: true })).toBeVisible();
  await expect(page.locator('.task-row')).toHaveCount(15);
  await expect(page.getByLabel('Task number 15', { exact: true })).toHaveText('15');
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await page.getByRole('button', { name: /Load more/i }).scrollIntoViewIfNeeded();
  await expect(page.getByLabel('Task number 30', { exact: true })).toBeAttached();
  await expect(page.locator('.task-row')).toHaveCount(30);
  await expect(page.getByLabel('Task number 16', { exact: true })).toHaveText('16');
  await page.getByRole('button', { name: /Load more/i }).scrollIntoViewIfNeeded();
  await expect(page.locator('.task-row')).toHaveCount(31);
  await expect(page.getByLabel('Task number 31', { exact: true })).toHaveText('31');
  await expect(page.getByRole('button', { name: /Load more/i })).toHaveCount(0);
  expect(pages.length).toBeGreaterThanOrEqual(3);
  expect(new URL(pages[0].url()).searchParams.get('limit')).toBe('15');
  await page.getByRole('button', { name: /^Completed/ }).click();
  await expect(page.getByText('Paged task 30', { exact: true })).toBeVisible();
  await expect(page.locator('.task-row')).toHaveCount(15);
  await expect(page.getByLabel('Task number 1', { exact: true })).toHaveText('1');
  await expect(page.getByRole('button', { name: /^Completed/ })).toContainText('15');
  await expect(page.getByRole('button', { name: /^Pending/ })).toContainText('16');
});

test('confirms duplicate titles while preserving the draft and allowing an explicit duplicate', async ({ page, request }) => {
  const initial = await request.post('/api/tasks', { data: { name: 'Existing task' } });
  expect(initial.status()).toBe(201);
  await page.goto('/');
  await page.getByLabel('Task title').fill('existing TASK');
  await page.getByRole('textbox', { name: 'Task description' }).fill('Keep this description draft');
  await page.getByRole('button', { name: 'Add task', exact: true }).click();
  const confirmation = page.getByRole('dialog', { name: 'Task already exists' });
  await expect(confirmation).toBeVisible();
  await expect(confirmation).toContainText(/existing task/i);
  await confirmation.getByRole('button', { name: 'Change title' }).click();
  await expect(confirmation).toHaveCount(0);
  await expect(page.getByLabel('Task title')).toBeFocused();
  await expect(page.getByLabel('Task title')).toHaveValue('existing TASK');
  await expect(page.getByRole('textbox', { name: 'Task description' })).toHaveText('Keep this description draft');
  await expect(page.locator('.task-row')).toHaveCount(1);
  await page.getByRole('button', { name: 'Add task', exact: true }).click();
  await expect(confirmation).toBeVisible();
  await confirmation.getByRole('button', { name: 'Create with same title' }).click();
  await expect(confirmation).toHaveCount(0);
  await expect(page.locator('.task-row')).toHaveCount(2);
  await expect(page.getByLabel('Task title')).toHaveValue('');
  const stored = await request.get('/api/tasks');
  const tasks = await stored.json();
  expect(tasks).toHaveLength(2);
  expect(tasks.map(task => task.name.toLowerCase())).toEqual(['existing task', 'existing task']);
  expect(tasks.find(task => task.description === 'Keep this description draft')).toBeTruthy();
});

test('searches task titles and descriptions after typing and restores the list when cleared', async ({ page, request }) => {
  await request.post('/api/tasks', { data: { name: 'Searchable alpha' } });
  await request.post('/api/tasks', { data: { name: 'Other beta', description: 'Unique hidden detail' } });
  await page.goto('/');
  await expect(page.locator('.task-row')).toHaveCount(2);
  const search = page.getByRole('searchbox', { name: 'Search tasks' });
  await search.fill('alpha');
  await expect(page.getByText('Other beta', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Searchable alpha', { exact: true })).toBeVisible();
  await expect(page.locator('.task-row')).toHaveCount(1);
  await search.fill('beta');
  await expect(page.getByText('Searchable alpha', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Other beta', { exact: true })).toBeVisible();
  await expect(page.locator('.task-row')).toHaveCount(1);
  const descriptionSearch = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/tasks' && url.searchParams.get('q') === 'hidden detail';
  });
  await search.fill('hidden detail');
  await descriptionSearch;
  await expect(page.getByText('Other beta', { exact: true })).toBeVisible();
  await expect(page.locator('.task-row')).toHaveCount(1);
  await search.clear();
  await expect(page.locator('.task-row')).toHaveCount(2);
  await expect(page.getByText('Searchable alpha', { exact: true })).toBeVisible();
  await expect(page.getByText('Other beta', { exact: true })).toBeVisible();
});
