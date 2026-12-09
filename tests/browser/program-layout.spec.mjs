import { test, expect } from '@playwright/test';

const program = [{ type: 'repeat', count: 3, body: [
  { type: 'walk' }, { type: 'repeat', count: 2, body: [{ type: 'light' }] },
] }, { type: 'turnLeft' }];

async function openProgram(page, saved = program) {
  await page.addInitScript(saved => {
    localStorage.setItem('lightbot_language', 'en');
    if (!localStorage.getItem('lightbot_program_level_15')) {
      localStorage.setItem('lightbot_program_level_15', JSON.stringify({ version: 1, program: saved }));
    }
  }, saved);
  await page.goto('/#/level/15');
  await expect(page.locator('#runButton')).toHaveText('Run');
}

async function expectCounterRow(row, inline) {
  const label = await row.locator('.lb-instruction-label').boundingBox();
  const count = await row.locator('.lb-repeat-count').boundingBox();
  if (inline) {
    expect(count.y).toBeLessThan(label.y + label.height);
    expect(count.y + count.height).toBeGreaterThan(label.y);
    expect((await row.boundingBox()).height).toBeLessThanOrEqual(52);
  } else {
    expect(count.y).toBeGreaterThanOrEqual(label.y + label.height);
  }
  const remove = await row.locator('.lb-instruction-delete').boundingBox();
  expect(count.x + count.width <= remove.x + 1 || count.y >= remove.y + remove.height - 1).toBe(true);
  const bounds = await row.boundingBox();
  expect(count.x + count.width).toBeLessThanOrEqual(bounds.x + bounds.width + 1);
}

test('touch program counters adapt to row width and keep usable controls', async ({ page, hasTouch }, testInfo) => {
  test.skip(!hasTouch, 'Touch program layout');
  await openProgram(page);
  const outer = page.locator('#mainProgram > li > .repeat');
  for (const [width, height, inline] of [[320, 568, false], [430, 932, true], [768, 1024, true], [667, 375, false]]) {
    await page.setViewportSize({ width, height });
    await expectCounterRow(outer, inline);
    const scroll = page.locator('.game-program-scroll');
    expect(await scroll.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    for (const control of await outer.locator('.lb-drag-handle, .lb-instruction-delete, .lb-repeat-count button, input').all()) {
      const box = await control.boundingBox();
      expect(box.width + 0.001).toBeGreaterThanOrEqual(44);
      expect(box.height + 0.001).toBeGreaterThanOrEqual(44);
    }
    await page.screenshot({ path: testInfo.outputPath(`program-${width}x${height}.png`), scale: 'css' });
  }
  await page.setViewportSize({ width: 768, height: 1024 });
  await outer.locator('[data-repeat-step="1"]').tap();
  await expect(outer.locator('input')).toHaveValue('4');
  await page.reload();
  await expect(outer.locator('input')).toHaveValue('4');
  await expectCounterRow(outer, true);
});

test('deep loops wrap their counters without wasting wide tablet rows', async ({ page, hasTouch }, testInfo) => {
  test.skip(!hasTouch, 'Nested touch layout');
  let nested = [{ type: 'walk' }];
  for (let depth = 0; depth < 8; depth++) nested = [{ type: 'repeat', count: 2, body: nested }];
  await page.setViewportSize({ width: 430, height: 932 });
  await openProgram(page, nested);
  const rows = page.locator('#mainProgram .repeat');
  await expectCounterRow(rows.first(), true);
  await expectCounterRow(rows.last(), false);
  expect(await page.locator('.game-program-scroll').evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await page.setViewportSize({ width: 768, height: 1024 });
  for (const row of await rows.all()) await expectCounterRow(row, true);
  await page.screenshot({ path: testInfo.outputPath('nested-tablet.png'), scale: 'css' });
});
