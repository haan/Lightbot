import { test, expect } from '@playwright/test';

// CSS viewport sizes, each checked upright and rotated. This includes small
// phones, today's tall phones, tablets, laptops and a large desktop window.
const sizes = [[320, 568], [360, 640], [375, 667], [390, 844], [412, 915], [430, 932],
  [768, 1024], [744, 1133], [820, 1180], [1024, 1366], [1032, 1376], [720, 1280], [900, 1440]];

for (const size of sizes) {
  for (const [width, height] of [size, [...size].reverse()]) {
    test(`${width}x${height} all screens`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height });
      await page.addInitScript(() => {
        localStorage.setItem('lightbot_language', 'en');
        localStorage.setItem('lightbot_program_level_15', JSON.stringify({ version: 1, program: [
          { type: 'repeat', count: 3, body: [{ type: 'walk' }, { type: 'light' }] },
          { type: 'turnLeft' },
        ] }));
      });
      const measurements = {};
      for (const [screen, route, id] of [
        ['welcome', '/', 'welcomeScreen'], ['levels', '/#/levels', 'levelSelectScreen'],
        ['help', '/#/help', 'helpScreen'], ['achievements', '/#/achievements', 'achievementsScreen'],
        ['game', '/#/level/15', 'gameScreen'],
      ]) {
        await page.goto(route);
        await expect(page.locator('#' + id)).toBeVisible();
        if (screen === 'welcome') await expect(page.locator('.welcome-start')).toHaveText('Start Game');
        if (screen === 'help') {
          // Use the longest lesson to check text scrolling as well as media.
          if (await page.locator('#helpTopicSelect').isVisible()) await page.locator('#helpTopicSelect').selectOption('howTo');
          else await page.locator('label[for="help-topic-howTo"]').click();
          await expect.poll(() => page.locator('#videoPlayer').evaluate(video => video.readyState)).toBeGreaterThanOrEqual(2);
          await page.locator('#videoPlayer').evaluate(video => new Promise(resolve => {
            video.pause();
            video.addEventListener('seeked', resolve, { once: true });
            video.currentTime = 0.25;
          }));
        }
        await page.locator('#' + id + ' img').evaluateAll(images => Promise.all(images.map(image => image.decode())));
        await page.screenshot({ path: testInfo.outputPath(`${screen}.png`), animations: 'disabled', scale: 'css' });
        measurements[screen] = await page.locator('#' + id).evaluate(el => {
          const viewport = { width: innerWidth, height: innerHeight };
          const clipped = [...el.querySelectorAll('button, select')].filter(control => {
            if (!control.getClientRects().length) return false;
            if (getComputedStyle(control).visibility === 'hidden') return false;
            // Program contents deliberately scroll; the palette and execution
            // controls must stay visible even when the program is long.
            if (control.closest('.game-program-scroll')) return false;
            const r = control.getBoundingClientRect();
            return r.x < -1 || r.right > viewport.width + 1 || r.y < -1 || r.bottom > viewport.height + 1;
          }).map(control => control.id || control.textContent.trim());
          return { viewport, pageOverflow: document.documentElement.scrollWidth > innerWidth,
            screenOverflowX: el.scrollWidth > el.clientWidth + 1, clipped };
        });
        expect.soft(measurements[screen].pageOverflow, `${screen}: page width`).toBe(false);
        expect.soft(measurements[screen].screenOverflowX, `${screen}: screen width`).toBe(false);
        expect.soft(measurements[screen].clipped, `${screen}: controls fit viewport`).toEqual([]);
      }
      await testInfo.attach('layout-measurements', { body: JSON.stringify(measurements, null, 2), contentType: 'application/json' });
    });
  }
}
