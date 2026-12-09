import { defineConfig } from '@playwright/test';
import base from './playwright.config.mjs';

export default defineConfig({
  ...base,
  testDir: './tests/layout',
  outputDir: '.tmp/layout-audit/current',
  projects: [{ name: 'responsive', use: { browserName: 'chromium', hasTouch: true, isMobile: true } }],
});
