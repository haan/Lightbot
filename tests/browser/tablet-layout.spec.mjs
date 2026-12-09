import { test, expect } from '@playwright/test';

// Keep rotation and persistence in each case without making all ten high-DPI
// WebKit captures share one timeout on slower CI runners.
for (const [name, sizes] of [
  ['standard tablets', [[768, 1024], [1024, 768]]],
  ['iPad mini', [[744, 1133], [1133, 744]]],
  ['browser toolbars', [[768, 900], [1024, 640]]],
  ['iPad Pro', [[1376, 1032], [1032, 1376]]],
  ['large tablets', [[1600, 1200], [1200, 1600]]],
]) {
  test(`tablet programs use the viewport across rotation: ${name}`, async ({ page, hasTouch }, testInfo) => {
    test.skip(!hasTouch, 'Touch tablet layout');
    test.setTimeout(60_000); // Includes high-DPI WebKit captures on CI.
    await page.addInitScript(() => {
      localStorage.setItem('lightbot_language', 'en');
      if (!localStorage.getItem('lightbot_program_level_15')) {
        localStorage.setItem('lightbot_program_level_15', JSON.stringify({ version: 1, program: [
          { type: 'repeat', count: 3, body: [
            { type: 'walk' }, { type: 'repeat', count: 2, body: [{ type: 'light' }] },
          ] }, { type: 'turnLeft' },
        ] }));
      }
    });
    await page.goto('/#/level/15');
    await expect(page.locator('#runButton')).toHaveText('Run');
    const outer = page.locator('#mainProgram > li > .repeat');
    await outer.locator('[data-repeat-step="1"]').tap();
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      const frame = await page.locator('#lightbot').boundingBox();
      expect(frame.width).toBeCloseTo(width, 0);
      expect(frame.height).toBeCloseTo(height, 0);
      await expect(outer.locator('input')).toHaveValue('4');
      for (const selector of ['#canvasContainer', '.command-palette', '.game-program-scroll', '#runButton', '#speedButton']) {
        await expect(page.locator(selector)).toBeInViewport({ ratio: 1 });
      }
      const scroll = page.locator('.game-program-scroll');
      expect(await scroll.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      expect((await scroll.boundingBox()).height).toBeGreaterThan(300);
      for (const row of await page.locator('#mainProgram .repeat').all()) {
        const label = await row.locator('.lb-instruction-label').boundingBox();
        const count = await row.locator('.lb-repeat-count').boundingBox();
        expect(count.y).toBeLessThan(label.y + label.height);
        expect(count.y + count.height).toBeGreaterThan(label.y);
      }
      const board = await page.locator('.game-board').boundingBox();
      const workspace = await page.locator('.game-workspace').boundingBox();
      if (width > height) expect(workspace.x).toBeGreaterThanOrEqual(board.x + board.width);
      else expect(workspace.y).toBeGreaterThanOrEqual(board.y + board.height);
      await expect.poll(() => page.locator('#gameCanvas').evaluate(canvas =>
        Math.abs(canvas.width - Math.round(canvas.clientWidth * devicePixelRatio)) <= 1
      )).toBe(true);
      await page.screenshot({ path: testInfo.outputPath(`tablet-${width}x${height}.png`), scale: 'css' });
    }
    await page.reload();
    await expect(outer.locator('input')).toHaveValue('4');
  });
}
