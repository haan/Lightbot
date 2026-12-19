import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/browser',
  outputDir: '.tmp/browser-results',
  fullyParallel: true,
  workers: 2,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: 'http://127.0.0.1:4175',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'android', use: { ...devices['Pixel 5'] } },
    { name: 'ios', use: { ...devices['iPhone 13'] } },
    { name: 'ipad-mini', testMatch: '**/tablet-layout.spec.mjs', use: { ...devices['iPad Mini'] } },
    // Safari-engine coverage uses Playwright's WebKit build, not the Safari app.
    { name: 'safari-desktop', use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 900 } } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } } },
    { name: 'edge-desktop', use: { ...devices['Desktop Edge'], channel: 'msedge', viewport: { width: 1280, height: 900 } } },
    { name: 'edge-touch', use: { browserName: 'chromium', channel: 'msedge', viewport: { width: 390, height: 844 }, hasTouch: true } },
    { name: 'firefox-desktop', use: { ...devices['Desktop Firefox'], viewport: { width: 1280, height: 900 } } },
    // Firefox supports touch input and responsive viewports, but not Playwright's isMobile option.
    { name: 'firefox-touch', use: { browserName: 'firefox', viewport: { width: 390, height: 844 }, hasTouch: true } },
  ],
  webServer: {
    // Vite 8.4 locks a project to one dev process by default. Tests use their
    // own fixed port so they can run alongside the developer's usual server.
    command: 'npm run dev:web -- --host 127.0.0.1 --port 4175 --strictPort --bypass-lock',
    // Exercise the live menu layout without picking up a developer's real feedback form.
    env: { VITE_FEEDBACK_URL: 'https://form.taxi/s/playwright' },
    url: 'http://127.0.0.1:4175',
    reuseExistingServer: !process.env.CI,
  },
});
