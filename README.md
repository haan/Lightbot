# Lightbot

Lightbot is an educational puzzle game about programming and logical thinking.

The player controls a small robot and must guide it to light up all blue tiles in each level.  
Instead of moving the robot directly, you build a **program** from simple instructions  
(move forward, turn left or right, jump, light up, and repeat). Repeats can be nested.
This makes Lightbot well-suited for introductory courses on algorithms, control
flow, and problem decomposition.

---

## Play online

You can play Lightbot directly in your browser:

- https://lightbot.lu

No installation or account is required for the online version.

---

## Downloading and running Lightbot locally

1. Download the `lightbot-v*.zip` asset from the [Releases page](https://github.com/haan/Lightbot/releases).
2. Unpack the entire archive, keeping the `img/` and `media/` folders beside `index.html`.
3. Open `index.html` in your browser (no server required).

GitHub's automatically generated source archives need to be built first; follow
the source build instructions below.

---

## Localization

The game supports English, German, French, and Serbian in Latin and Cyrillic scripts.
Translations are bundled into the release build. Add new languages in the source
and rebuild the game.

Translations live in:

```text
src/locales/translations.en.js
src/locales/translations.de.js
src/locales/translations.fr.js
src/locales/translations.srb_lat.js
src/locales/translations.srb_cir.js
```

### Best practice for contributing a new language

1. Copy an existing file (for example `translations.en.js`) to a new file like `translations.it.js`.
2. Translate the **values** while preserving the message keys and placeholders such as `{{count}}`.
   Add the plural forms required by the language; the Serbian files provide examples.
3. Give the file a unique exported constant, then import and register it in
   `src/lightbot/lightbot.view.canvas.ui.translate.js` using the language's BCP 47 tag.
4. Add the language option to the language selector in `index.html`.
5. Build and check the translated interface, then open a Pull Request with all changed files.

Only Pull Requests are accepted for new translations.

---

## Building from source

If you prefer to build the game yourself (or modify the code):

1. **Clone the repository**

   ```bash
   git clone https://github.com/haan/Lightbot.git
   cd Lightbot
   ```

2. **Install dependencies**

   Install [Node.js](https://nodejs.org/) 26.12.1 or a newer 26.x release
   and npm 11.19.0. The version in `.nvmrc` is also used by CI and release builds.
   With nvm-windows, run `nvm install 26.12.1` and `nvm use 26.12.1`;
   with nvm on macOS/Linux, run `nvm install` and `nvm use`.
   Check `node --version`, then run:

   ```bash
   npm ci
   ```

3. **Start the dev server**

   ```bash
   npm run dev
   ```

4. **Build the game**

   ```bash
   npm run build
   ```

   This outputs the offline build to `dist/`, with JavaScript and CSS embedded in
   `index.html` and images and media in adjacent folders.

5. **Run locally**

   Open `dist/index.html` in your browser. Keep the rest of `dist/` with it when
   copying or distributing the game.

For deployment to a web server, run `npm run build:web` and serve `dist-web/`.
This build uses separate JavaScript and CSS assets and is intended to be served
over HTTP(S).

### Teacher feedback on the website

The welcome screen can offer a feedback form in all five interface languages.
It sends a message and an optional reply address directly to [Form.taxi](https://docs.form.taxi/en/form-setup)
when the teacher selects **Send feedback**. The game never saves drafts on the
device. Messages stay in the form after an error and clear on success or close.

1. Create a form connection in Form.taxi and enable email notifications. Check
   the recipient and use **Submissions** to review messages and spam.
2. In [Spam Shield](https://docs.form.taxi/en/spam-protection), enable the
   spam filter and the `_gotcha` honeypot. Allow every hostname serving the
   website, including both `lightbot.lu` and `www.lightbot.lu` for the main site.
3. Review the [privacy settings](https://docs.form.taxi/en/privacy), set the
   submission retention period to 30 days and include the provider in your
   site's privacy notice. Form.taxi also records IP addresses and browser details.
4. Put the **public form endpoint** in the Git-ignored `.env.web.local` at
   the repository root, or set it in the web build environment.

   ```dotenv
   VITE_FEEDBACK_URL=https://form.taxi/s/YOUR_FORM_CODE
   ```

   Replace `YOUR_FORM_CODE` with the code from the panel. Never put an API key
   in this file. Vite embeds the public URL in the website JavaScript.
5. Run `npm run build:web` after any configuration change and deploy the
   contents of `dist-web/`. A build without the endpoint hides the feedback link.

`npm run dev:web` uses the configured endpoint. Without one it shows a preview
with sending disabled. Local submissions may be filtered as spam if the local
hostname is outside the allowlist. Browser tests use a test URL and intercept
submissions. The regular `npm run dev` and the offline release built with
`npm run build` omit the feature. The web-only source, including translations,
lives in `src/web/`.

### Media and caching

Music is loaded only when the player enables sound. Muted navigation remembers
the selected track without loading it. The MP3 filenames include the first 12
hexadecimal characters of their SHA-256 hash; replacing a track requires renaming
it with its new hash and updating the URLs in `lightbot.view.canvas.ui.media.js`.
The tests verify that these hashes match the files.

Deploy the generated `.htaccess` alongside the web build. On Apache with
`mod_headers` enabled and `AllowOverride FileInfo` permitted, it gives versioned
music a one-year immutable cache lifetime. Other servers need the equivalent
`Cache-Control: public, max-age=31536000, immutable` rule for those filenames.
Retain previous music files during deployments so already-open games can still
request their original URLs, including `menu.mp3` and `game.mp3` on the first
upgrade to versioned filenames.

Run the code checks with:

```bash
npm run lint
node --test tests/*.test.mjs
```

---

## Mobile controls and browser checks

The desktop start page retains its original artwork and centered menu: Start Game
above a single row of tools and preferences. Touch devices and smaller windows use
the responsive start-page layout.

Lightbot adapts to portrait and landscape screens. Tap a command to append it to the
main program. To insert it inside a Repeat, hold the palette command briefly and
drag it into the outlined repeat body. On touch screens, move existing commands
with their dotted grip; swipe elsewhere in the program to scroll. Escape cancels
an active drag and restores the instruction to its original position. Rotation keeps
the program and its running or paused state. The Speed button opens the slider on
touch and compact layouts.

Touch instruction rows keep Repeat counters inline when the row has enough room,
and wrap them below the label in narrow editors or deeply nested loops. Nested
loops use compact spacing and visible guide lines, while controls retain 44px
touch targets and empty loops retain space for dropping commands.

Touch layouts use the full viewport without an upper device-width cutoff. Tablets
stack the board above the editor in portrait and give the program a wider panel
in landscape, including the 1376 × 1032 iPad Pro viewport.

The browser regression suite covers responsive layouts, desktop mouse editing,
saved nested programs, and rotation in these profiles:

| Browser | Profiles | Implementation |
| --- | --- | --- |
| Chromium | `desktop`, `android` | Bundled Chromium, including Pixel phone emulation |
| Safari engine | `safari-desktop`, `ios`, `ipad-mini` | Playwright WebKit with desktop Safari, iPhone and iPad mini profiles |
| Microsoft Edge | `edge-desktop`, `edge-touch` | Installed stable Edge via the `msedge` channel |
| Firefox | `firefox-desktop`, `firefox-touch` | Bundled Firefox |

Edge and Firefox touch profiles use a narrow viewport with touch enabled; they
are not Android browser installations. Playwright does not support its `isMobile`
option in Firefox. WebKit provides Safari-engine coverage, not testing of the
installed Safari app. Cancellation and movement-threshold regressions use
injected touch/pointer events across all three engines; trusted multi-event touch
drag and scroll gestures run in Chromium and Edge. Firefox Responsive Design Mode
and physical iPhone/Android checks remain useful before release.

The `ipad-mini` profile runs the focused tablet layout tests. The other profiles
run the broader browser suite, skipping checks that do not apply to their input
capabilities.

The full suite also requires Microsoft Edge. Use an existing installation or run
`npx playwright install msedge` first; this installs the system browser rather
than a bundled test engine. On Linux, add `--with-deps` to the browser installation
command below to install required system libraries. CI installs all required
browsers and system libraries automatically.

```bash
npx playwright install chromium webkit firefox
npm run test:browser
# Run just the Firefox profiles:
npm run test:browser -- --project=firefox-desktop --project=firefox-touch
# Run Safari-engine and Edge profiles:
npm run test:browser -- --project=safari-desktop --project=ios --project=ipad-mini --project=edge-desktop --project=edge-touch
```

Tests start their own local Vite server. Screenshots and failure traces are saved
under `.tmp/browser-results/`. CI runs the same suite alongside the existing Node
tests, lint and both builds.

`npm run test:layouts` captures Welcome, Levels, Help, Achievements and Gameplay
at 13 viewport sizes in both orientations (26 viewports, 130 screenshots). It
checks page width and whether navigation, menu, palette and execution controls
fit on screen. Long Help text, achievements and programs scroll within their
panels. The matrix runs in CI; screenshots are saved in `.tmp/layout-audit/current/`.

## Using Lightbot in teaching

Lightbot was designed with teaching in mind. Typical use cases include:

- Introducing **basic programming concepts** (sequencing, counted loops, nested loops)
- Practicing **algorithmic thinking** and planning
- Comparing correct solutions by **program length** and use of loops

Medals are based on the number of instructions in the program, including loop
bodies counted once, rather than the number of steps executed by the robot.

Teachers are free to:

- Run the online version in class
- Provide the offline build from the Releases page
- Fork the repository and customize levels and interface to their needs

---

## Credits

- Development: Laurent Haan  
- Interface: Zenobia Homan  
- Robot artwork: surt  
- Music: hektikmusic  
- Original Lightbot concept: https://lightbot.com/

---

## License

This project is released under the **MIT License**.  
See the [`LICENSE`](LICENSE) file for the full license text.
