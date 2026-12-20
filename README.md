# Lightbot

[**Play online**](https://lightbot.lu) · [**Download for offline use**](https://github.com/haan/Lightbot/releases)

Lightbot is a programming puzzle game with 16 levels. In each level, write a
program that guides a robot to light up every blue tile. Start with simple
moves, then use loops and nested loops to describe longer routes.

Play in your browser without an account or installation. The game is available
in multiple languages.

## How to play

1. Select **Start Game** and choose a level.
2. Click or tap an instruction to add it to the end of your program. Use
   **Forward**, **Left**, **Right**, and **Jump** to move around the board.
   Use **Light** to turn a blue tile yellow. Using it again turns the tile blue.
3. Drag instructions to rearrange them. To build a loop, add **Repeat**, set
   the count, and drag instructions inside. Press **Esc** to cancel a drag.
4. Select **Run** to watch the robot follow your program. You can **Pause**
   and **Resume** at any time. **Reset** restores the board and lets you
   edit your program without losing your instructions.

**On a touch screen**, briefly hold a new instruction before dragging it into
a loop. To move an instruction already in the program, drag its dotted grip.
Swipe elsewhere in the program to scroll. Tap **Speed** to adjust how fast
the robot moves.

## Play offline

1. Download the `lightbot-v*.zip` file from [Releases](https://github.com/haan/Lightbot/releases).
2. Extract the entire archive. Keep `img/` and `media/` beside `index.html`.
3. Open `index.html` in a browser. No server is required.

GitHub's **Source code** archives require a [build](#build-from-source) first.

## Use Lightbot in class

Ask students to solve a level, then look for a sequence they can replace with
a loop. Have them predict which tiles the robot will visit before they run the
revised program.

**Medals reward short programs.** Try replacing four consecutive **Forward**
instructions with a **Repeat** block set to 4. Put one **Forward** inside.
The robot follows the same path. For medals, the loop and its contents count
once each, so the program uses just two instructions.

You can share the offline build with students or
[customize the levels](src/lightbot/lightbot.model.map.js) in your own copy.

On the website, look for **Share feedback** on the welcome screen to send
classroom suggestions. Include your email if you'd like a reply. Please
leave out student names and personal details.

## Build from source

Use [Node.js](https://nodejs.org/) 26.12.1 or a newer 26.x release and npm
11.19.0. The [`.nvmrc`](.nvmrc) file pins the Node.js version used by CI.

```bash
git clone https://github.com/haan/Lightbot.git
cd Lightbot
npm ci
npm run dev
```

Open the local URL printed by Vite. To create a production build, run one of
these commands from the project directory.

| Command | How to run the build |
| --- | --- |
| `npm run build` | Open `dist/index.html` directly. Distribute the entire `dist/` folder. |
| `npm run build:web` | Serve the contents of `dist-web/` over HTTP(S). |

See the [web deployment guide](docs/deployment.md) for the optional feedback
form and music caching. The [testing guide](docs/testing.md) covers lint,
Node.js tests, and Playwright browser and layout checks.

## Contribute a translation

1. Copy [`translations.en.js`](src/locales/translations.en.js) to a new file
   in [`src/locales/`](src/locales/), such as `translations.it.js`.
2. Translate the values, preserving keys and placeholders such as `{{count}}`.
   See the [Serbian translation](src/locales/translations.srb_lat.js) for plural forms.
3. Give the exported constant a unique name. Import and register it in the
   [translation setup](src/lightbot/lightbot.view.canvas.ui.translate.js)
   using the language's BCP 47 tag.
4. Add the language to the selector in [`index.html`](index.html) and translate
   the [web feedback form](src/web/translations.js).
5. Check the game and feedback form with `npm run dev:web`. Submit all changes
   in a pull request. Translations are bundled when the game is built.

## Credits

- Development by Laurent Haan
- Interface by Zenobia Homan
- Robot artwork by surt
- Music by hektikmusic
- [Original Lightbot concept](https://lightbot.com/)

## License

Lightbot is released under the [MIT License](LICENSE).
