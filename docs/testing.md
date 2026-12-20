# Test Lightbot

Run these checks from the project root after
[installing the dependencies](../README.md#build-from-source).

```bash
npm run lint
node --test tests/*.test.mjs
```

## Browser tests

The full Playwright suite needs Chromium, WebKit, Firefox, and Microsoft Edge.
Install the bundled browsers with the following command. On Linux, add
`--with-deps` to install the required system libraries.

```bash
npx playwright install chromium webkit firefox
```

If stable Edge is missing, `npx playwright install msedge` installs it as
a system browser. To run the full suite, use `npm run test:browser`. To
select specific profiles, pass one or more `--project` options.

```bash
npm run test:browser -- --project=desktop --project=android
```

| Browser | [Playwright profiles](../playwright.config.mjs) | Coverage |
| --- | --- | --- |
| Chromium | `desktop`, `android` | Desktop and Pixel 5 emulation |
| WebKit | `safari-desktop`, `ios`, `ipad-mini` | Desktop Safari, iPhone 13, and iPad mini emulation |
| Microsoft Edge | `edge-desktop`, `edge-touch` | Installed stable Edge on desktop and a narrow touch viewport |
| Firefox | `firefox-desktop`, `firefox-touch` | Bundled Firefox on desktop and a narrow touch viewport |

The [browser tests](../tests/browser/) cover mouse and touch editing, nested
loops, saved programs, rotation, media loading, and feedback. The `ipad-mini`
profile runs only the tablet layout tests. Other profiles skip tests that
require unavailable input methods.

Playwright simulates cancellation and small pointer movements across engines.
Multi-event touch drags and scrolling run in Chromium and Edge. For release
checks, try the actual Safari app, physical iPhone and Android devices, and
Firefox Responsive Design Mode as well.

## Layout checks

Run `npm run test:layouts` with Chromium installed. The
[layout tests](../tests/layout/screens.spec.mjs) capture the welcome screen,
level selection, help, achievements, and gameplay at 13 sizes in both
orientations. They check for horizontal overflow and controls clipped by
the viewport. Long programs can scroll inside the editor.

Both Playwright suites start a local Vite server with a test feedback URL.
Feedback tests intercept submissions. Look in `.tmp/browser-results/` for
browser screenshots and failure traces and in `.tmp/layout-audit/current/`
for the 130 layout screenshots.

[CI](../.github/workflows/ci.yml) installs the browsers and system libraries,
runs the checks above, audits dependencies, and builds both distributions.
