import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lightbot_language', 'en'));
  await page.goto('/#/level/15');
  await expect(page.locator('#runButton')).toHaveText('Run');
});

async function expectIdle(page) {
  await expect(page.locator('.lb-drag-preview, .sortable-ghost, .sortable-chosen, .lb-dragging, .lb-drop-active, .lb-drop-hover, .lb-drop-before, .lb-drop-after')).toHaveCount(0);
  // A cancelled hold can leave Sortable reserved without a visible preview.
  expect(await page.locator('#mainProgram').evaluate(list => {
    const Sortable = list._lightbotSortable.constructor;
    return Boolean(Sortable.active || Sortable.dragged);
  })).toBe(false);
}

async function startMouseDrag(page, source) {
  // Sortable deliberately rejects grabs while a prior move is still animating.
  await expect.poll(() => source.evaluate(el => !el.closest('li').animated)).toBe(true);
  await source.hover();
  const bounds = await source.boundingBox();
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width / 2 + 10, bounds.y + bounds.height / 2, { steps: 3 });
  await expect(page.locator('.lb-drag-preview')).toHaveCount(1);
}

for (const stage of ['before entering a loop', 'inside a loop', 'over the palette']) {
  test(`Escape cancels palette dragging ${stage} without inserting on release`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.locator('#instructionsContainer .repeat').click();
    const saved = await page.evaluate(() => localStorage.getItem('lightbot_program_level_15'));
    const body = page.locator('#mainProgram .lb-repeat-body ul');
    await startMouseDrag(page, page.locator('#instructionsContainer .walk'));
    if (stage === 'inside a loop') {
      await body.hover();
      await expect(body.locator(':scope > li')).toHaveCount(1);
    }
    await page.keyboard.press('Escape');
    await expectIdle(page);
    if (stage === 'over the palette') await page.locator('#instructionsContainer .walk').hover();
    else await body.hover();
    await page.mouse.up();
    await expect(body.locator(':scope > li')).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('lightbot_program_level_15'))).toBe(saved);
    await expect(page.locator('#instructionsContainer ul > li')).toHaveCount(6);
    await page.locator('#instructionsContainer .light').click();
    await expect(page.locator('#mainProgram > li')).toHaveCount(2);
    await expectIdle(page);
  });
}

test('Escape restores an instruction moved into a loop and allows the next drag', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  for (const type of ['walk', 'repeat', 'light']) await page.locator('#instructionsContainer .' + type).click();
  const saved = await page.evaluate(() => localStorage.getItem('lightbot_program_level_15'));
  const source = page.locator('#mainProgram > li > .walk');
  const body = page.locator('#mainProgram .lb-repeat-body ul');
  // Removing Walk from above the loop shifts the loop up by one row. Its old
  // center ends up over Light. Aim inside both the empty and filled bounds.
  const dropPoint = { position: { x: 24, y: 8 } };
  await startMouseDrag(page, source);
  await body.hover(dropPoint);
  await expect(body.locator(':scope > li > .walk')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expectIdle(page);
  await page.mouse.up();
  await expect(page.locator('#mainProgram > li').first().locator(':scope > .walk')).toHaveCount(1);
  await expect(body.locator(':scope > li')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('lightbot_program_level_15'))).toBe(saved);
  await startMouseDrag(page, source);
  await body.hover(dropPoint);
  await expect(body.locator(':scope > li > .walk')).toHaveCount(1);
  await page.mouse.up();
  await expect(body.locator(':scope > li > .walk')).toHaveCount(1);
  await expectIdle(page);
});

test('Escape restores a nested repeat together with its body and count', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const program = [{ type: 'repeat', count: 3, body: [
    { type: 'repeat', count: 7, body: [{ type: 'light' }] }, { type: 'walk' },
  ] }, { type: 'turnLeft' }];
  await page.evaluate(program => localStorage.setItem('lightbot_program_level_15', JSON.stringify({ version: 1, program })), program);
  await page.reload();
  const saved = await page.evaluate(() => localStorage.getItem('lightbot_program_level_15'));
  const body = page.locator('#mainProgram > li > .lb-repeat-body > .lb-repeat-body-inner > ul');
  const nested = body.locator(':scope > li > .repeat');
  await startMouseDrag(page, nested);
  const last = await page.locator('#mainProgram > li > .turnLeft').boundingBox();
  await page.mouse.move(last.x + 80, last.y + last.height + 16, { steps: 5 });
  await expect(page.locator('#mainProgram > li > .repeat')).toHaveCount(2);
  await page.keyboard.press('Escape');
  await expectIdle(page);
  await page.mouse.up();
  await expect(nested.locator('input')).toHaveValue('7');
  await expect(body.locator(':scope > li').first().locator('.light')).toHaveCount(1);
  await expect(page.locator('#mainProgram > li')).toHaveCount(2);
  expect(await page.evaluate(() => localStorage.getItem('lightbot_program_level_15'))).toBe(saved);
});

// Inject cancellation and precise movement independently of OS gesture heuristics.
// Emit paired pointer/touch events, as a touch-capable browser does. Real taps
// below and the Chromium CDP test cover the browser-generated click sequence.
async function touchSequence(locator) {
  const box = await locator.boundingBox();
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  return async (phase, dx = 0) => locator.evaluate((target, { phase, point, dx }) => {
    const coords = { clientX: point.x + dx, clientY: point.y };
    const ended = phase === 'end' || phase === 'cancel';
    const types = { start: 'pointerdown', move: 'pointermove', end: 'pointerup', cancel: 'pointercancel' };
    target.dispatchEvent(new PointerEvent(types[phase], {
      bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch', isPrimary: true,
      button: 0, buttons: ended ? 0 : 1, ...coords,
    }));
    // WebKit exposes Touch but does not permit constructing it. Inject the
    // event's contact data explicitly; browser-generated taps are tested too.
    const touch = { identifier: 1, target, ...coords };
    const event = new Event('touch' + phase, { bubbles: true, cancelable: true });
    Object.defineProperties(event, {
      touches: { value: ended ? [] : [touch] },
      targetTouches: { value: ended ? [] : [touch] },
      changedTouches: { value: [touch] },
    });
    target.dispatchEvent(event);
  }, { phase, point, dx });
}

test('palette taps add once and leave no drag following the cursor', async ({ page, hasTouch }) => {
  for (const [index, type] of ['walk', 'repeat', 'light'].entries()) {
    const command = page.locator('#instructionsContainer .' + type);
    if (hasTouch) await command.tap();
    else await command.click();
    await expect(page.locator('#mainProgram > li')).toHaveCount(index + 1);
    // Wait beyond the hold timer, then move without pressing a button.
    await page.waitForTimeout(220);
    await page.mouse.move(150, 500);
    await expectIdle(page);
    await expect(page.locator('#mainProgram > li')).toHaveCount(index + 1);
  }
});

test('rapid taps and mouse double-clicks each add one command per activation', async ({ page, hasTouch }) => {
  const command = page.locator('#instructionsContainer .walk');
  if (hasTouch) {
    const box = await command.boundingBox();
    for (let tap = 0; tap < 4; tap++) await page.touchscreen.tap(box.x + 30, box.y + 20);
    await expect(page.locator('#mainProgram > li')).toHaveCount(4);
    await page.locator('#clearButton').click();
  }
  await command.dblclick();
  await expect(page.locator('#mainProgram > li')).toHaveCount(2);
  await expectIdle(page);
});

test('Firefox responsive-mode extra mouse click does not turn two taps into three commands', async ({ page }) => {
  const command = page.locator('#instructionsContainer .walk');
  // Replay Mozilla bug 1680414: touch click, extra mouse click, touch click.
  // The extra click has no corresponding mouse pointerdown. Native Playwright
  // taps do not use Firefox's Responsive Design Mode touch simulator.
  await command.evaluate(row => {
    function tap(detail, extraClick = false) {
      row.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 1, button: 0 }));
      row.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 1, button: 0 }));
      if (extraClick) row.dispatchEvent(new PointerEvent('click', { bubbles: true, cancelable: true, pointerType: 'mouse', detail }));
      row.dispatchEvent(new PointerEvent('click', { bubbles: true, cancelable: true, pointerType: 'touch', detail }));
    }
    tap(1);
    tap(2, true);
  });
  await expect(page.locator('#mainProgram > li')).toHaveCount(2);
  await expectIdle(page);
  // A real mouse gesture immediately after touch is legitimate on hybrid devices.
  await command.dblclick();
  await expect(page.locator('#mainProgram > li')).toHaveCount(4);
  await command.press('Enter');
  await command.press('Space');
  await command.evaluate(row => row.click());
  await expect(page.locator('#mainProgram > li')).toHaveCount(7);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('lightbot_program_level_15')).program.length)).toBe(7);
});

for (const stage of ['hold', 'drag']) {
  test(`cancelling a touch ${stage} releases palette and program drags`, async ({ page, hasTouch }) => {
    test.skip(!hasTouch, 'Touch cancellation');
    await page.locator('#instructionsContainer .walk').tap();
    const saved = await page.evaluate(() => localStorage.getItem('lightbot_program_level_15'));
    for (const selector of ['#instructionsContainer .repeat', '#mainProgram .lb-drag-handle']) {
      const gesture = await touchSequence(page.locator(selector));
      await gesture('start');
      expect(await page.locator('#mainProgram').evaluate(list => Boolean(list._lightbotSortable.constructor.dragged))).toBe(true);
      if (stage === 'drag') {
        await page.waitForTimeout(220);
        await gesture('move', 10);
        await expect(page.locator('.lb-drag-preview')).toHaveCount(1);
        await expect(page.locator('#mainProgram')).toHaveClass(/lb-drop-active/);
      }
      await gesture('cancel');
      // Check that neither an outstanding delay nor a later hover revives the drag.
      await page.waitForTimeout(350);
      await page.mouse.move(150, 500);
      await expectIdle(page);
      expect(await page.evaluate(() => localStorage.getItem('lightbot_program_level_15'))).toBe(saved);
      await expect(page.locator('#mainProgram > li')).toHaveCount(1);
    }
    await page.locator('#instructionsContainer .light').tap();
    await expect(page.locator('#mainProgram > li')).toHaveCount(2);
    await expectIdle(page);
  });
}

test('small movement after a hold does not start dragging', async ({ page, hasTouch }) => {
  test.skip(!hasTouch, 'Touch movement threshold');
  const gesture = await touchSequence(page.locator('#instructionsContainer .walk'));
  await gesture('start');
  expect(await page.locator('#mainProgram').evaluate(list => Boolean(list._lightbotSortable.constructor.dragged))).toBe(true);
  await page.waitForTimeout(220);
  await gesture('move', 1);
  await page.waitForTimeout(80);
  await expect(page.locator('.lb-drag-preview')).toHaveCount(0);
  await gesture('end');
  await expectIdle(page);
});

test('a real touch with slight movement still adds exactly one instruction', async ({ page, browserName, hasTouch }) => {
  test.skip(browserName !== 'chromium' || !hasTouch, 'Trusted multi-event touch input uses Chromium CDP');
  const session = await page.context().newCDPSession(page);
  try {
    const box = await page.locator('#instructionsContainer .walk').boundingBox();
    const x = box.x + 30, y = box.y + 20;
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await page.waitForTimeout(220);
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 1, y }] });
    await page.waitForTimeout(80);
    await expect(page.locator('.lb-drag-preview')).toHaveCount(0);
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(page.locator('#mainProgram > li')).toHaveCount(1);
    await expectIdle(page);
  } finally {
    await session.detach();
  }
});
