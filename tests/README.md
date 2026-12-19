# Tests

```sh
npm run build        # tests run against dist/, so build first
npm run test:unit    # pure rules (tests/unit, node:test, no browser)
npm run test:e2e     # browser tests (tests/e2e, node:test + Playwright Chromium)
npm test             # build + both
```

Run one file or one test:

```sh
node --test tests/e2e/count.test.mjs
node --test --test-name-pattern="tie" tests/e2e/games.test.mjs
```

## Requirements

- Node 22.13 or newer.
- Playwright's Chromium, downloaded once with `npx playwright install chromium`.

## How the e2e tests work

- `tests/e2e/helpers.mjs` starts `scripts/serve.mjs` on a free port per test file and launches one Chromium per file.
  Each test gets a fresh browser context; a request to any other site is blocked and fails the test.
- **Deterministic dice.** An init script replaces `Math.random`. Calls coming from `rollDie` (detected from the stack)
  take the next face from `window.__dice` (push with `pushDice(page, 4, 1, ...)`); every other caller
  (confetti, praise, sound, Piggy's spot) gets a seeded generator.
- **Speed.** Most tests emulate `prefers-reduced-motion: reduce`, which turns off the game's animations and shortens its
  waits. `motion.test.mjs` (and a few others) run with full motion.
- **State probe.** `state(page)` and `waitState(page, fn)` read the controller's state through the page's own
  `js/game.js` module. They are only used for waiting and assertions, never to drive the game.
- **Reload / restore.** The game only restores through `window.claude.hot`. `openGame(app, { saved })` fakes it:
  `hot.ready(cb)` calls `cb({ S: saved })`, and `hot.snapshot(fn)` stores `fn` as `window.__snapshot` so a test can take a real
  snapshot and load it in a new page. `makeState()` / `player()` build saved states.
- Every test asserts that the page logged no console errors and threw no page errors.

## Screen sizes

`fit.test.mjs` checks tablet, laptop and desktop sizes: the page must not scroll, every control must be on screen,
and the setup, results and lesson windows must fit. `tutorial.test.mjs` walks the lesson on a 1280x600 screen.
Phones (under 700px wide) keep a one-column layout that scrolls.
