import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lightbot_language', 'en'));
});

async function openGame(page, level = 15) {
  await page.goto('/#/level/' + level);
  await expect(page.locator('#runButton')).toHaveText('Run');
}

async function expectNoPageOverflow(page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

test('welcome controls and credits fit short landscape and tall portrait screens', async ({ page }) => {
  await page.goto('/');
  for (const [width, height] of [[320, 568], [568, 320], [430, 932], [932, 430], [1024, 1366], [1280, 900]]) {
    await page.setViewportSize({ width, height });
    await expectNoPageOverflow(page);
    for (const control of await page.locator('#welcomeScreen button, #welcomeScreen select, #credits').all()) {
      await expect(control).toBeInViewport({ ratio: 1 });
    }
  }
  // Longer translations must not force a tool button outside the narrow menu.
  await page.setViewportSize({ width: 320, height: 568 });
  for (const language of ['de', 'fr', 'sr-Latn', 'sr-Cyrl']) {
    await page.locator('#languageSelect').selectOption(language);
    await expectNoPageOverflow(page);
    for (const control of await page.locator('#welcomeScreen button, #welcomeScreen select').all()) {
      await expect(control).toBeInViewport({ ratio: 1 });
    }
  }
});

test('board, palette and execution controls fit phone and tablet orientations', async ({ page, hasTouch }, testInfo) => {
  test.skip(!hasTouch, 'Mobile layout matrix');
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await openGame(page);
  for (const [width, height] of [[320, 568], [360, 640], [390, 844], [430, 932], [768, 1024], [1024, 768], [844, 390], [667, 375]]) {
    await page.setViewportSize({ width, height });
    await expectNoPageOverflow(page);
    await expect(page.locator('#canvasContainer')).toBeInViewport({ ratio: 1 });
    if (height >= 600 || width > height) {
      await expect(page.locator('#runButton')).toBeInViewport({ ratio: 1 });
      await expect(page.locator('.command-palette')).toBeInViewport({ ratio: 1 });
    }
    await expect.poll(() => page.locator('#gameCanvas').evaluate(canvas => {
      const rect = canvas.getBoundingClientRect();
      const ratio = Math.min(3, window.devicePixelRatio);
      return Math.abs(canvas.width - Math.round(rect.width * ratio)) <= 1 && Math.abs(canvas.height - Math.round(rect.height * ratio)) <= 1;
    })).toBe(true);
    const board = await page.locator('.game-board').boundingBox();
    const workspace = await page.locator('.game-workspace').boundingBox();
    if (width >= 900 || (width >= 640 && width > height)) expect(workspace.x).toBeGreaterThan(board.x + board.width);
    else expect(workspace.y).toBeGreaterThan(board.y + board.height);
    await page.screenshot({ path: testInfo.outputPath(`game-${width}x${height}.png`) });
  }
  expect(errors).toEqual([]);
});

test('menus, Help selection and language changes remain usable on narrow screens', async ({ page, hasTouch }, testInfo) => {
  test.skip(!hasTouch, 'Mobile menus');
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/');
  await expect(page.locator('.welcome-start')).toHaveText('Start Game');
  await expectNoPageOverflow(page);
  await page.screenshot({ path: testInfo.outputPath('welcome.png') });
  await page.locator('#welcomeScreen .helpButton').tap();
  await expect(page.locator('#helpTopicSelect option')).toHaveCount(10);
  await page.locator('#helpTopicSelect').selectOption('repeat');
  await expect(page.locator('#helpDetailTitle')).toHaveText('Instruction: Repeat');
  await expect(page.locator('#help-topic-repeat')).toBeChecked();
  await page.screenshot({ path: testInfo.outputPath('help.png') });
  await page.locator('#helpScreen .mainMenuButton').tap();
  await page.locator('#welcomeScreen .achievementsButton').tap();
  await expectNoPageOverflow(page);
  await page.screenshot({ path: testInfo.outputPath('achievements.png') });
  await page.locator('#achievementsScreen .mainMenuButton').tap();
  for (const language of ['en', 'de', 'fr', 'sr-Latn', 'sr-Cyrl']) {
    await page.locator('#languageSelect').selectOption(language);
    await page.locator('.welcome-start').tap();
    await expect(page.locator('.lb-level-tile')).toHaveCount(16);
    await expectNoPageOverflow(page);
    await page.locator('.lb-level-tile').first().tap();
    await expectNoPageOverflow(page);
    await expect(page.locator('#runButton')).toBeInViewport({ ratio: 1 });
    await page.locator('#gameScreen .levelSelectButton').tap();
    await page.locator('#levelSelectScreen .mainMenuButton').tap();
  }
});

test('saved nested programs survive rotation during pause and reset stays editable', async ({ page, hasTouch }) => {
  await page.addInitScript(() => localStorage.setItem('lightbot_program_level_15', JSON.stringify({
    version: 1, program: [{ type: 'repeat', count: 99, body: [{ type: 'repeat', count: 99, body: [{ type: 'turnRight' }] }] }],
  })));
  await openGame(page);
  const saved = await page.evaluate(() => localStorage.getItem('lightbot_program_level_15'));
  await expect(page.locator('#mainProgram li')).toHaveCount(3);
  if (hasTouch) {
    for (const selector of ['.lb-drag-handle', '.lb-instruction-delete', '.lb-repeat-count button', '.lb-repeat-count input']) {
      const bounds = await page.locator('#mainProgram ' + selector).first().boundingBox();
      // Firefox can report a 44px CSS box as 43.999992px.
      expect(bounds.width + 0.001, selector).toBeGreaterThanOrEqual(44);
      expect(bounds.height + 0.001, selector).toBeGreaterThanOrEqual(44);
    }
  }
  await page.locator('#runButton').click();
  await expect(page.locator('#runButton')).toHaveText('Pause');
  await page.locator('#runButton').click();
  await expect(page.locator('#runButton')).toHaveText('Resume');
  const program = await page.locator('#mainProgram').innerHTML();
  await page.setViewportSize(hasTouch ? { width: 844, height: 390 } : { width: 1000, height: 760 });
  await expect(page.locator('#runButton')).toHaveText('Resume');
  await expect(page.locator('#gameScreen')).toHaveClass(/is-executing/);
  expect(await page.locator('#mainProgram').innerHTML()).toBe(program);
  expect(await page.evaluate(() => localStorage.getItem('lightbot_program_level_15'))).toBe(saved);
  await page.locator('#resetButton').click();
  await expect(page.locator('#runButton')).toHaveText('Run');
  await expect(page.locator('#mainProgram .is-active')).toHaveCount(0);
  await page.locator('#instructionsContainer .walk').click();
  await expect(page.locator('#mainProgram > li')).toHaveCount(2);
});

test('speed panel opens, updates speed and closes on Escape or an outside tap', async ({ page, hasTouch }) => {
  test.skip(!hasTouch, 'Compact speed control');
  await openGame(page);
  await expect(page.locator('#speedSlider')).toBeHidden();
  await page.locator('#speedButton').tap();
  await expect(page.locator('#speedSlider')).toBeVisible();
  const previousSpeed = Number(await page.locator('#speedSlider').inputValue());
  await page.locator('#speedSlider').focus();
  await page.locator('#speedSlider').press('ArrowRight');
  const speed = await page.locator('#speedSlider').inputValue();
  expect(Number(speed)).toBeGreaterThan(previousSpeed);
  await page.keyboard.press('Escape');
  await expect(page.locator('#speedButton')).toHaveAttribute('aria-expanded', 'false');
  await page.locator('#speedButton').tap();
  await expect(page.locator('#speedSlider')).toHaveValue(speed);
  await page.locator('#gameLevelTitle').tap();
  await expect(page.locator('#speedSlider')).toBeHidden();
});

// Chromium's trusted touch events exercise native scrolling and Sortable's hold delay.
async function touchGesture(page, from, to, hold = false, followTarget, edgeHold = 150) {
  const session = await page.context().newCDPSession(page);
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from.x, y: from.y }] });
  if (hold) await page.waitForTimeout(220);
  for (let step = 1; step <= 12; step++) {
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{
      x: from.x + (to.x - from.x) * step / 12,
      y: from.y + (to.y - from.y) * step / 12,
    }] });
    await page.waitForTimeout(20);
  }
  // In-flow drag placeholders can move a nested target; follow it as a player would.
  if (followTarget) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const bounds = await followTarget.boundingBox();
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: bounds.x + bounds.width / 2, y: bounds.y + 22 }] });
      await page.waitForTimeout(180);
    }
  }
  await page.waitForTimeout(edgeHold);
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await session.detach();
}

test('touch dragging builds nested loops without duplicate taps, and ordinary swipes scroll', async ({ page, browserName, hasTouch }, testInfo) => {
  test.skip(browserName !== 'chromium' || !hasTouch, 'Trusted multi-event touch input uses Chromium CDP');
  await page.setViewportSize({ width: 390, height: 844 });
  await openGame(page);
  await page.locator('#instructionsContainer .repeat').tap();
  const palette = await page.locator('#instructionsContainer .repeat').boundingBox();
  const body = page.locator('#mainProgram > li:not(.sortable-ghost) > .lb-repeat-body > .lb-repeat-body-inner > ul');
  const target = await body.boundingBox();
  await touchGesture(page, { x: palette.x + palette.width / 2, y: palette.y + 24 }, { x: target.x + target.width / 2, y: target.y + 22 }, true, body);
  await expect(page.locator('#mainProgram > li')).toHaveCount(1);
  await expect(body.locator(':scope > li')).toHaveCount(1);
  const inner = body.locator('.lb-repeat-body ul');
  const innerBounds = await inner.boundingBox();
  const walk = await page.locator('#instructionsContainer .walk').boundingBox();
  await touchGesture(page, { x: walk.x + walk.width / 2, y: walk.y + 24 }, { x: innerBounds.x + innerBounds.width / 2, y: innerBounds.y + 22 }, true, inner);
  await expect(inner.locator(':scope > li > .walk')).toHaveCount(1);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('lightbot_program_level_15')).program);
  expect(stored).toEqual([{ type: 'repeat', count: 2, body: [{ type: 'repeat', count: 2, body: [{ type: 'walk' }] }] }]);
  await page.screenshot({ path: testInfo.outputPath('nested-program.png'), scale: 'css' });
  await page.reload();
  await expect(page.locator('#mainProgram li')).toHaveCount(3);
  // A long flat program makes the distinction between scrolling and reordering observable.
  await page.locator('#clearButton').tap();
  for (let i = 0; i < 12; i++) await page.locator('#instructionsContainer .walk').tap();
  const scroll = page.locator('.game-program-scroll');
  await scroll.evaluate(el => { el.scrollTop = 0; });
  const before = await page.evaluate(() => localStorage.getItem('lightbot_program_level_15'));
  const bounds = await scroll.boundingBox();
  await touchGesture(page, { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height - 30 }, { x: bounds.x + bounds.width / 2, y: bounds.y + 35 });
  await expect.poll(() => scroll.evaluate(el => el.scrollTop)).toBeGreaterThan(30);
  expect(await page.evaluate(() => localStorage.getItem('lightbot_program_level_15'))).toBe(before);
});

test('touch grips move commands into and out of repeats and auto-scroll long programs', async ({ page, browserName, hasTouch }) => {
  test.skip(browserName !== 'chromium' || !hasTouch, 'Trusted touch gestures use Chromium CDP');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem('lightbot_program_level_15', JSON.stringify({
    version: 1, program: [{ type: 'walk' }, { type: 'repeat', count: 2, body: [{ type: 'light' }] }, { type: 'turnLeft' }],
  })));
  await openGame(page);
  const body = page.locator('#mainProgram > li > .lb-repeat-body > .lb-repeat-body-inner > ul');
  const grip = await page.locator('#mainProgram > li > .walk .lb-drag-handle').boundingBox();
  const target = await body.boundingBox();
  await touchGesture(page, { x: grip.x + 22, y: grip.y + 24 }, { x: target.x + 70, y: target.y + 22 }, true, body);
  await expect(body.locator(':scope > li')).toHaveCount(2);
  await expect(page.locator('#mainProgram > li')).toHaveCount(2);
  const nestedGrip = await body.locator('.walk .lb-drag-handle').boundingBox();
  const last = await page.locator('#mainProgram > li > .turnLeft').boundingBox();
  await touchGesture(page, { x: nestedGrip.x + 22, y: nestedGrip.y + 24 }, { x: last.x + 80, y: last.y + last.height + 16 }, true);
  await expect(page.locator('#mainProgram > li')).toHaveCount(3);
  await expect(body.locator(':scope > li')).toHaveCount(1);

  await page.locator('#clearButton').tap();
  // Allow the post-drag click suppression to expire before tapping the palette.
  await page.waitForTimeout(320);
  await page.locator('#instructionsContainer .light').tap();
  for (let i = 0; i < 19; i++) await page.locator('#instructionsContainer .walk').tap();
  const scroll = page.locator('.game-program-scroll');
  await scroll.evaluate(el => { el.scrollTop = 0; });
  const firstGrip = await page.locator('#mainProgram > li > .light .lb-drag-handle').boundingBox();
  const scrollBounds = await scroll.boundingBox();
  await touchGesture(page, { x: firstGrip.x + 22, y: firstGrip.y + 24 }, { x: scrollBounds.x + 100, y: scrollBounds.y + scrollBounds.height - 8 }, true, null, 800);
  await expect.poll(() => scroll.evaluate(el => el.scrollTop)).toBeGreaterThan(60);
  await expect(page.locator('#mainProgram > li')).toHaveCount(20);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('lightbot_program_level_15')).program);
  expect(saved[0].type).toBe('walk');
  expect(saved.filter(instruction => instruction.type === 'light')).toHaveLength(1);
});

test('desktop keeps its side-by-side editor and mouse dragging', async ({ page, hasTouch }, testInfo) => {
  test.skip(hasTouch, 'Desktop regression');
  await openGame(page);
  await expect(page.locator('#speedSlider')).toBeVisible();
  await expect(page.locator('#speedButton')).toBeHidden();
  await page.locator('#instructionsContainer .repeat').click();
  const command = page.locator('#instructionsContainer .walk');
  const bounds = await command.boundingBox();
  await command.hover();
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width / 2 + 10, bounds.y + bounds.height / 2, { steps: 3 });
  await expect(page.locator('.lb-drag-preview')).toHaveCount(1);
  await page.locator('#mainProgram .lb-repeat-body ul').hover();
  await expect(page.locator('#mainProgram .lb-repeat-body .walk')).toHaveCount(1);
  await page.mouse.up();
  await expect(page.locator('#mainProgram .lb-repeat-body .walk')).toHaveCount(1);
  await expectNoPageOverflow(page);
  await page.screenshot({ path: testInfo.outputPath('desktop.png') });
});

test('a completed puzzle opens usable dialogs and retains the program after returning', async ({ page, hasTouch }, testInfo) => {
  if (hasTouch) await page.setViewportSize({ width: 360, height: 640 });
  await openGame(page, 0);
  for (const type of ['walk', 'walk', 'light']) await page.locator('#instructionsContainer .' + type).click();
  await page.locator('#runButton').click();
  await expect(page.locator('#levelCompleteDialog')).toHaveAttribute('open', '', { timeout: 10000 });
  // Medals and achievements use the same modal presentation; close the topmost one first.
  for (let i = 0; i < 4 && await page.locator('.lb-dialog[open]').count(); i++) {
    const dialog = page.locator('.lb-dialog[open]').last();
    await expect(dialog.locator('button')).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: testInfo.outputPath(`completion-${i}.png`), scale: 'css' });
    await dialog.locator('button').click();
  }
  await expect(page.locator('#levelSelectScreen')).toBeVisible();
  await page.locator('.lb-level-tile').first().click();
  await expect(page.locator('#mainProgram > li')).toHaveCount(3);
});
