# Roll and count coins

[![Deploy](https://github.com/WebDev-Guy/kids-coin-roll/actions/workflows/deploy.yml/badge.svg)](https://github.com/WebDev-Guy/kids-coin-roll/actions/workflows/deploy.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Buy me a coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-ffdd00?logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/webdev_guy)

A free browser game that teaches kids ages 5 to 7 to recognize and count US coins.

**[Play it now](https://webdev-guy.github.io/kids-coin-roll/)**

## How to play

Each turn has three steps, shown one at a time:

1. **Roll** the die.
2. **Find the coin** that matches your number on the coin chart, and tap it.
3. **Put it in** any empty circle on your board.

After 12 rolls each, players count their coins and type the total. The most money wins.

| Roll              | 1     | 2      | 3    | 4       | 5      | 6      |
| ----------------- | ----- | ------ | ---- | ------- | ------ | ------ |
| **With quarters** | Penny | Nickel | Dime | Quarter | Penny  | Nickel |
| **3 coins**       | Penny | Nickel | Dime | Penny   | Nickel | Dime   |

**Who can play**

- **Just me:** try to beat your best score.
- **Me vs Piggy:** play against the computer.
- **Two players:** take turns on one device.

**Help for kids**

- "How to play" is an interactive 8-step lesson.
- Piggy reads the instructions aloud. Sound can be turned off.
- The Hint button and wrong answers give a little more help each time.

The game works on phones, tablets and computers.

## Privacy

There are no accounts, ads or analytics, and the game loads nothing from other sites. Settings and the best score stay in
the browser.

## Development

The game is plain HTML, TypeScript and SCSS, with no framework or runtime dependencies. You need Node 22.13 or newer.

```sh
npm ci
npm run watch      # build, rebuild on change, and serve http://localhost:5173
```

| Command             | What it does                                    |
| ------------------- | ----------------------------------------------- |
| `npm run build`     | Build once into `dist/`                         |
| `npm run serve`     | Serve `dist/` (build first)                     |
| `npm run check`     | Check formatting, lint and types                |
| `npm run format`    | Fix formatting                                  |
| `npm test`          | Build, then run all tests                       |
| `npm run test:unit` | Run the unit tests (build first)                |
| `npm run test:e2e`  | Run the browser tests in Chromium (build first) |

Before the first browser test, run `npx playwright install chromium`. See [tests/README.md](tests/README.md) for how the
tests work.

### Where things are

| Path                 | What it holds                                   |
| -------------------- | ----------------------------------------------- |
| `src/index.html`     | The page                                        |
| `src/ts/rules.ts`    | Game rules, with no page code                   |
| `src/ts/game.ts`     | Game flow: turns, counting, hints and results   |
| `src/ts/view.ts`     | HTML for the board, counting screen and dialogs |
| `src/ts/tutorial.ts` | The "How to play" lesson                        |
| `src/ts/main.ts`     | Startup and event handling                      |
| `src/styles/`        | SCSS, compiled to `dist/styles.css`             |
| `scripts/`           | Build helpers and the local server              |
| `tests/`             | Unit and browser tests                          |

### Deployment

Changes reach `main` through pull requests. Each push to `main` runs the checks and tests, then publishes the game to GitHub
Pages. The branch rules are recorded in `.github/rulesets/main.json`.

## Contributing

Bug reports, ideas and code are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md), and report security problems as described
in [SECURITY.md](SECURITY.md).

If your kids enjoy the game, you can [buy me a coffee](https://buymeacoffee.com/webdev_guy). Thank you!

## License

[MIT](LICENSE). The Fredoka font has its own license, the SIL Open Font License 1.1.
