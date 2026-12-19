// Shared helpers for the browser tests (node:test + Playwright).
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright';
import { startServer } from '../../scripts/serve.mjs';

export const QUARTER_MAP = { 1: 'p', 2: 'n', 3: 'd', 4: 'q', 5: 'p', 6: 'n' };
export const CLASSIC_MAP = { 1: 'p', 2: 'n', 3: 'd', 4: 'p', 5: 'n', 6: 'd' };
export const VALUE = { p: 1, n: 5, d: 10, q: 25 };
export const coinFor = (die, quarters = true) => (quarters ? QUARTER_MAP : CLASSIC_MAP)[die];
export const sumDice = (dice, quarters = true) => dice.reduce((s, d) => s + VALUE[coinFor(d, quarters)], 0);

/** One browser and one server per test file. */
export async function startApp() {
  const server = await startServer(0);
  const { port } = server.address();
  const browser = await chromium.launch();
  return {
    browser,
    url: `http://localhost:${port}/`,
    async close() {
      await browser.close();
      await new Promise((ok) => server.close(ok));
    },
  };
}

/**
 * Math.random replacement installed before the page's scripts run.
 * Calls made from rules.ts `rollDie` take the next value of `window.__dice`
 * (a die face 1..6), so every roll is scripted; when the queue is empty they
 * fall back to `window.__dieDefault`, then to a seeded generator.
 * Every other caller (confetti, praise, sound, Piggy's spot) gets a seeded
 * LCG, so runs are repeatable without the test having to count those calls.
 */
function installRandom(cfg) {
  let seed = cfg.seed >>> 0;
  const lcg = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  window.__dice = [...cfg.dice];
  window.__dieDefault = cfg.dieDefault;
  window.__rolls = [];
  Math.random = function random() {
    const stack = new Error().stack || '';
    if (stack.includes('rollDie')) {
      const v = window.__dice.length ? window.__dice.shift() : (window.__dieDefault ?? 1 + Math.floor(lcg() * 6));
      window.__rolls.push(v);
      return (v - 0.5) / 6;
    }
    return lcg();
  };
  for (const [k, v] of Object.entries(cfg.storage)) localStorage.setItem(k, v);
  if (cfg.hot) {
    const saved = cfg.saved;
    window.claude = {
      hot: {
        ready(cb) {
          cb(saved === undefined ? {} : { S: saved });
        },
        snapshot(fn) {
          window.__snapshot = fn;
        },
      },
    };
  }
}

/**
 * Opens the game in a fresh context.
 * opts.motion: 'reduce' (default, fast) or 'no-preference' (full animations)
 * opts.dice: scripted die faces; opts.saved: state handed to window.claude.hot.ready
 * opts.storage: localStorage entries set before load (values are raw strings)
 */
export async function openGame(app, opts = {}) {
  const context = await app.browser.newContext({
    reducedMotion: opts.motion ?? 'reduce',
    viewport: opts.viewport ?? { width: 1280, height: 900 },
  });
  // The game must work from its own files alone, so a request to any other site is an error.
  const offsite = [];
  await context.route(
    (url) => url.origin !== new URL(app.url).origin,
    (route) => {
      offsite.push(`off-site request: ${route.request().url()}`);
      return route.abort();
    },
  );
  context.setDefaultTimeout(10000);
  const page = await context.newPage();
  page.errors = offsite;
  page.on('console', (m) => {
    if (m.type() === 'error') page.errors.push(`console: ${m.text()}`);
  });
  page.on('pageerror', (e) => page.errors.push(`pageerror: ${e.message}`));
  await page.addInitScript(installRandom, {
    seed: opts.seed ?? 42,
    dice: opts.dice ?? [],
    dieDefault: opts.dieDefault ?? null,
    storage: opts.storage ?? {},
    hot: opts.hot ?? opts.saved !== undefined,
    saved: opts.saved,
  });
  await page.goto(app.url);
  page.close = async () => context.close();
  if (opts.noWait) {
    await page.waitForLoadState('load');
    await page.waitForTimeout(300);
    return page;
  }
  await page.waitForFunction(() => document.getElementById('stage')?.innerHTML !== '');
  // Same module instance the page uses (ES modules are singletons per URL): read-only probe.
  await page.evaluate(async () => {
    window.__game = await import('/js/game.js');
  });
  page.close = async () => context.close();
  return page;
}

export function assertNoErrors(page) {
  assert.deepEqual(page.errors, [], 'no console errors or page errors');
}

/** Read-only peek at the controller state (same module instance as the page uses). */
export const state = (page) => page.evaluate(() => window.__game.state());
export const phase = async (page) => (await state(page)).phase;
export const msg = (page) => page.locator('#msg').textContent();

/** Waits until `fn(state, arg)` is true. It runs here, not in the page, whose security policy forbids eval. */
export async function waitState(page, fn, arg, timeout = 15000) {
  const deadline = Date.now() + timeout;
  while (!fn(await state(page), arg)) {
    if (Date.now() > deadline) throw new Error(`Timed out after ${timeout}ms waiting for state: ${fn}`);
    await sleep(25);
  }
}
export const waitPhase = (page, ph, timeout) => waitState(page, (s, p) => s.phase === p, ph, timeout);

export const pushDice = (page, ...dice) => page.evaluate((d) => window.__dice.push(...d), dice);

/** Picks the coin set (0 = classic, 1 = quarters) and a mode on the setup dialog. */
export async function chooseGame(page, mode, quarters = true) {
  await page.click(`#dialog [data-act=coinset][data-v="${quarters ? 1 : 0}"]`);
  await page.click(`#dialog [data-act=mode][data-m=${mode}]`);
  await page.locator('#overlay').waitFor({ state: 'hidden' });
}

/** One human turn: roll `die`, pick the matching coin, place it in the first empty circle (or `spot`). */
export async function humanTurn(page, die, { quarters = true, spot } = {}) {
  await waitState(page, (s) => s.phase === 'roll' && !s.players[s.turn].pig);
  await page.locator('#roll:not([disabled])').waitFor();
  await pushDice(page, die);
  await page.click('#roll');
  await waitPhase(page, 'pick');
  await page.click(`#tc-${coinFor(die, quarters)}`);
  await waitPhase(page, 'place');
  const target =
    spot === undefined ? page.locator('.spot:not(.is-full):not([disabled])').first() : page.locator(`#sp${spot}`);
  await target.click();
  await waitState(page, (s) => s.phase !== 'place');
}

/** Types a number on the keypad and taps the check. */
export async function keypad(page, digits, ok = true) {
  for (const d of String(digits)) await page.click(`[data-act=key][data-k="${d}"]`);
  if (ok) await page.click('[data-act=key][data-k=ok]');
}

/** Taps every counting coin in order. */
export async function tapAll(page) {
  const n = await page.locator('.count__coin').count();
  for (let k = 0; k < n; k++) await page.click(`#cc${k}`);
}

/** A saved state for window.claude.hot, built like rules.ts newGame. */
export function makeState(patch = {}) {
  const mode = patch.mode ?? 'solo';
  const players =
    mode === 'solo'
      ? [player('You')]
      : mode === 'two'
        ? [player('Player 1'), player('Player 2')]
        : [player('You'), player('Piggy', true)];
  return {
    mode,
    quarters: true,
    started: true,
    players,
    turn: 0,
    phase: 'roll',
    roll: null,
    picked: null,
    wrong: 0,
    hint: 0,
    countP: 0,
    tally: [],
    entry: '',
    countWrong: 0,
    spins: 0,
    msg: '',
    ...patch,
  };
}
export function player(name, pig = false, coins = '', total = null) {
  return {
    name,
    pig,
    coins: coins
      .padEnd(12, '.')
      .split('')
      .map((c) => (c === '.' ? null : c)),
    total,
  };
}
