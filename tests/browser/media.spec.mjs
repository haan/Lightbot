import { test, expect } from '@playwright/test';

const music = /\/media\/audio\//;

test('muted welcome and game navigation makes no music requests', async ({ page, browserName }) => {
  const requests = [];
  page.on('request', request => { if (music.test(request.url())) requests.push(request.url()); });
  await page.goto('/');
  const audio = page.locator('#audioPlayer');
  await expect(page.locator('#welcomeScreen')).toBeVisible();
  await expect(audio).toHaveAttribute('preload', 'none');
  for (const hash of ['#/level/0', '#/', '#/level/1']) {
    await page.evaluate(hash => { location.hash = hash; }, hash);
    await expect(page.locator(hash === '#/' ? '#welcomeScreen' : '#gameScreen')).toBeVisible();
    expect(await audio.getAttribute('src')).toBeNull();
  }
  // Give speculative media loading time to reach the network if it regresses.
  await page.waitForTimeout(300);
  expect(requests).toEqual([]);
  await page.locator('#gameScreen .audioToggleButton').click();
  await expect(audio).toHaveAttribute('src', /game\.[0-9a-f]{12}\.mp3$/);
  // WebKit's native media loader does not consistently expose network events
  // through Playwright. Check actual playback in every engine instead.
  await expect.poll(() => audio.evaluate(el => !el.paused && el.currentTime > 0)).toBe(true);
  if (browserName !== 'webkit') expect(requests.length).toBeGreaterThan(0);
  expect(requests.every(url => url.includes('/game.'))).toBe(true);
});

test('muting defers track changes and re-enabling plays the current screen music', async ({ page }) => {
  await page.goto('/');
  const audio = page.locator('#audioPlayer');
  await page.locator('#welcomeScreen .audioToggleButton').click();
  await expect.poll(() => audio.evaluate(el => !el.paused && el.currentTime > 0)).toBe(true);
  const menuSource = await audio.getAttribute('src');
  expect(menuSource).toMatch(/menu\.[0-9a-f]{12}\.mp3$/);
  await page.locator('#welcomeScreen .audioToggleButton').click();
  await expect.poll(() => audio.evaluate(el => el.paused && el.muted)).toBe(true);
  await page.evaluate(() => { location.hash = '#/level/0'; });
  await expect(page.locator('#gameScreen')).toBeVisible();
  await expect(audio).toHaveAttribute('src', menuSource);
  await page.locator('#gameScreen .audioToggleButton').click();
  await expect(audio).toHaveAttribute('src', /game\.[0-9a-f]{12}\.mp3$/);
  await expect.poll(() => audio.evaluate(el => !el.paused && el.currentTime > 0)).toBe(true);
});
