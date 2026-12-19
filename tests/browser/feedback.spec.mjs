import { test, expect } from '@playwright/test';

const provider = 'https://form.taxi/**';

test.beforeEach(async ({ page }) => {
  // Never send a real message, even when reusing an existing local server.
  await page.route(provider, route => route.abort());
});

test('feedback follows the menu language and stays out of gameplay', async ({ page }) => {
  const requests = [];
  page.on('request', request => {
    if (new URL(request.url()).hostname === 'form.taxi') requests.push(request.url());
  });
  await page.goto('/');
  const link = page.locator('.feedback-link');
  const dialog = page.locator('#feedbackDialog');
  await expect(link).toBeVisible();
  await expect(dialog).toBeHidden();
  for (const [language, action, title] of [
    ['en', 'Share feedback', 'Teacher feedback'],
    ['de', 'Feedback geben', 'Feedback von Lehrkräften'],
    ['fr', 'Donnez votre avis', 'Avis des enseignants'],
    ['sr-Latn', 'Podelite utiske', 'Utisci nastavnika'],
    ['sr-Cyrl', 'Поделите утиске', 'Утисци наставника'],
  ]) {
    await page.locator('#languageSelect').selectOption(language);
    await expect(link).toContainText(action);
    await link.press('Enter');
    await expect(dialog).toHaveAccessibleName(title);
    await expect(dialog.locator('textarea')).toBeFocused();
    await expect(dialog).not.toContainText('feedback:');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(link).toBeFocused();
  }
  await page.locator('.welcome-start').click();
  await expect(link).toBeHidden();
  await page.locator('#levelSelectScreen .mainMenuButton').click();
  await link.click();
  await dialog.locator('textarea').fill('A private draft');
  await page.goBack();
  await expect(page.locator('#levelSelectScreen')).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect(dialog.locator('textarea')).toHaveValue('');
  await page.locator('.lb-level-tile').first().click();
  await expect(link).toBeHidden();
  expect(requests).toEqual([]);
});

test('submit validates input, sends once and clears the form on success', async ({ page }) => {
  const requests = [];
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  await page.route(provider, async route => {
    requests.push(route.request());
    await pending;
    await route.fulfill({ json: { success: true } });
  });
  await page.goto('/');
  await page.locator('.feedback-link').click();
  const dialog = page.locator('#feedbackDialog');
  const message = dialog.locator('textarea');
  const email = dialog.locator('input[type=email]');
  const submit = dialog.locator('button[type=submit]');
  await message.fill('    ');
  await submit.click();
  expect(await message.evaluate(el => el.validity.customError)).toBe(true);
  await message.fill('  Les élèves aimeraient plus de défis.  ');
  await email.fill('bad-address');
  await submit.click();
  expect(await email.evaluate(el => el.validity.typeMismatch)).toBe(true);
  expect(requests).toHaveLength(0);
  await email.fill('teacher@example.org');
  await submit.click();
  await expect(submit).toBeDisabled();
  await expect(submit).toHaveText('Sending…', { useInnerText: true });
  await dialog.locator('form').evaluate(form => form.requestSubmit());
  await expect.poll(() => requests.length).toBe(1);
  release();
  await expect(dialog.getByRole('status')).toContainText('Thank you');
  expect(requests).toHaveLength(1);
  const [request] = requests;
  expect(request.url()).toBe('https://form.taxi/s/playwright');
  expect(request.method()).toBe('POST');
  expect(request.headers().accept).toBe('application/json');
  const fields = await new Response(request.postDataBuffer(), {
    headers: { 'Content-Type': request.headers()['content-type'] },
  }).formData();
  expect(Object.fromEntries(fields)).toEqual({
    message: 'Les élèves aimeraient plus de défis.', email: 'teacher@example.org', _gotcha: '',
  });
  await dialog.locator('.feedback-success button').click();
  await page.locator('.feedback-link').click();
  await expect(message).toHaveValue('');
  await expect(email).toHaveValue('');
  await expect(dialog.getByRole('status')).toBeHidden();
});

test('failed submissions retain the message and allow retry without email', async ({ page }) => {
  let attempts = 0;
  const bodies = [];
  await page.route(provider, route => {
    bodies.push(route.request().postData());
    attempts++;
    if (attempts === 1) return route.abort();
    if (attempts === 2) return route.fulfill({ json: { success: false } });
    if (attempts === 3) return route.fulfill({ status: 503, body: 'Unavailable' });
    return route.fulfill({ json: { success: true } });
  });
  await page.goto('/');
  await page.locator('.feedback-link').click();
  const dialog = page.locator('#feedbackDialog');
  const message = dialog.locator('textarea');
  const submit = dialog.locator('button[type=submit]');
  await message.fill('More loops, please.');
  for (let i = 1; i <= 3; i++) {
    await submit.click();
    await expect.poll(() => attempts).toBe(i);
    await expect(dialog.getByRole('alert')).toBeVisible();
    await expect(message).toHaveValue('More loops, please.');
    await expect(message).toBeEditable();
    await expect(submit).toBeEnabled();
  }
  await submit.click();
  await expect(dialog.getByRole('status')).toBeVisible();
  expect(bodies).toHaveLength(4);
  for (const body of bodies) expect(body).not.toContain('name="email"');
});

test('the form fits small screens and discards cancelled drafts on shared devices', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  const link = page.locator('.feedback-link');
  await expect(link).toBeInViewport({ ratio: 1 });
  await link.click();
  const dialog = page.locator('#feedbackDialog');
  const box = dialog.locator('.lb-dialog-box');
  await dialog.locator('textarea').fill('A private draft');
  for (const [width, height] of [[320, 568], [568, 320]]) {
    await page.setViewportSize({ width, height });
    await expect(box).toBeInViewport({ ratio: 1 });
    expect(await box.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`feedback-${width}.png`), scale: 'css' });
  }
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await link.click();
  await expect(dialog.locator('textarea')).toHaveValue('');
});
