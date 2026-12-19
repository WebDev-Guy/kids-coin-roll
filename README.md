# Roll and count coins

[![Deploy](https://github.com/WebDev-Guy/kids-coin-roll/actions/workflows/deploy.yml/badge.svg)](https://github.com/WebDev-Guy/kids-coin-roll/actions/workflows/deploy.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Buy me a coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-ffdd00?logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/webdev_guy)

**[Play it now](https://webdev-guy.github.io/kids-coin-roll/)**

A money game for kids ages 5–7, based on a printed "roll a die, collect a coin" worksheet.
Written in plain HTML, TypeScript and SCSS, with no framework and no runtime dependencies.

## How it plays

1. Roll the die and find the number on the coin chart.
   - **With quarters** (default): 1 penny · 2 nickel · 3 dime · 4 quarter · 5 penny · 6 nickel
   - **3 coins** (the original worksheet): 1 or 4 penny · 2 or 5 nickel · 3 or 6 dime
2. Tap the matching coin in the coin bank, then tap any empty circle to put it there.
3. After 12 rolls, count the money: tap each coin (biggest first) to see the running total, then type the total.
4. The player with the most money wins.

Each turn is three screens, one thing to do on each: **Roll**, **Find the coin**, **Put it in**.

Modes: **Just me** (saves a best score), **Me vs Piggy** (the computer takes its own turns), **Two players** (one screen).
"How to play" is an 8-step interactive lesson. Hints, read-aloud and escalating help are there for wrong answers.

On tablets and computers (at least 700 x 560) the whole game fits on one screen, upright or sideways, with no scrolling;
the board's circles grow or shrink to the space available. Phones scroll when a step is taller than the screen, with
Piggy's speech bubble pinned at the top.

## Privacy

No accounts, ads or analytics, and nothing is loaded from other sites. Preferences and the best score stay in the browser.

## Develop

Needs Node 22.13 or newer.

```sh
npm ci
npm run watch      # rebuilds on change and serves http://localhost:5173
npm run build      # one-off build into dist/
npm run serve      # serve dist/ (ES modules don't load from file://)
npm run check      # formatting, lint and types (npm run format fixes formatting)
```

## Test

```sh
npm test           # build, then unit tests and browser tests
npm run test:unit  # pure game rules (node:test)
npm run test:e2e   # full games in a headless browser (first: npx playwright install chromium)
```

## Layout

```
src/
  index.html          page shell
  ts/
    rules.ts          pure game rules: no DOM, fully unit-tested
    game.ts           game flow: turns, counting, hints, results
    view.ts           markup for the board, counting screen and dialogs
    tutorial.ts       "How to play" lesson
    art.ts            SVG coins, die faces, Piggy
    audio.ts          sound effects and read-aloud
    fx.ts             animations (all off under prefers-reduced-motion)
    modal.ts          dialogs with focus trapping
    store.ts          localStorage preferences
    dom.ts            element lookup and HTML escaping
    main.ts           entry point and event wiring
  styles/             SCSS partials, compiled to dist/styles.css (_fit.scss: the no-scroll tablet and desktop layout)
scripts/              build helpers and a zero-dependency static server
tests/                unit and end-to-end tests
.github/              CI, deployment, Dependabot and branch rules
```

## Deploy

Every change to `main` is checked and then published to GitHub Pages by `.github/workflows/deploy.yml`.
`main` is protected: changes arrive by pull request, CI and code scanning must be clean, and the owner has to approve. The rules are kept in
`.github/rulesets/main.json`.

## Support

If your kids enjoy the game, you can [buy me a coffee](https://buymeacoffee.com/webdev_guy). Thank you!

Contributions are welcome too: see [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE). The Fredoka font is licensed separately under the SIL Open Font License 1.1.
