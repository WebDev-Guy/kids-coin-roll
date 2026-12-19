// On tablets and computers the whole game fits on one screen: no page scrolling, nothing cut off.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, openGame, assertNoErrors, makeState, player } from './helpers.mjs';

let app;
before(async () => {
  app = await startApp();
});
after(async () => {
  await app?.close();
});

// Tablets upright and sideways, laptops (with room left for the browser's own toolbars) and desktops.
const SIZES = [
  [768, 1024],
  [820, 1180],
  [1024, 768],
  [1180, 820],
  [1024, 600],
  [1280, 600],
  [1366, 657],
  [1440, 789],
  [1920, 969],
];

/** The three screens of a turn, with what has to be on each. */
const SCREENS = [
  [{ phase: 'roll' }, ['#scene', '#roll', '#strip']],
  [{ phase: 'pick', roll: 4, hint: 1 }, ['#rolled', '.chart__row', '.tray__coin']],
  [{ phase: 'place', roll: 1, picked: 'p' }, ['#held', '.spot']],
];
const playing = (quarters, screen = SCREENS[1][0]) =>
  makeState({
    mode: 'two',
    quarters,
    ...screen,
    players: [player('Player 1', false, quarters ? 'qdnpp' : 'ddnpp'), player('Player 2', false, 'nnpd')],
  });
const counting = makeState({ mode: 'solo', phase: 'count', hint: 2, players: [player('You', false, 'qqdddnnnnppp')] });

/** Problems with how the page fits: page scrolling, or a control that sits outside the screen. */
const fitProblems = (page, selectors) =>
  page.evaluate((sels) => {
    const out = [];
    const de = document.documentElement;
    if (de.scrollHeight > innerHeight) out.push(`page scrolls down by ${de.scrollHeight - innerHeight}px`);
    if (de.scrollWidth > innerWidth) out.push(`page scrolls sideways by ${de.scrollWidth - innerWidth}px`);
    for (const sel of sels) {
      const els = [...document.querySelectorAll(sel)];
      if (!els.length) out.push(`${sel}: missing`);
      for (const el of els) {
        const r = el.getBoundingClientRect();
        if (r.width < 20 || r.height < 20) out.push(`${sel}${el.id ? '#' + el.id : ''} is too small to see`);
        if (r.top < 0 || r.left < 0 || r.bottom > innerHeight + 0.5 || r.right > innerWidth + 0.5)
          out.push(`${sel}${el.id ? '#' + el.id : ''} is off screen`);
      }
    }
    // A tray tile's name and value stay inside the tile.
    for (const tile of document.querySelectorAll('.tray__coin')) {
      const t = tile.getBoundingClientRect();
      for (const part of tile.children) {
        const r = part.getBoundingClientRect();
        if (r.left < t.left - 0.5 || r.right > t.right + 0.5 || r.top < t.top - 0.5 || r.bottom > t.bottom + 0.5)
          out.push(`${tile.id}: ${part.textContent || 'coin'} spills out of its tile`);
      }
    }
    return out;
  }, selectors);

for (const [width, height] of SIZES) {
  test(`${width}x${height}: every screen of a turn fits`, async () => {
    const check = async (quarters, screen, controls) => {
      const page = await openGame(app, { viewport: { width, height }, saved: playing(quarters, screen) });
      try {
        assert.deepEqual(
          await fitProblems(page, ['.top', '#talk', '#steps', ...controls]),
          [],
          `${screen.phase}, ${quarters ? 'with quarters' : 'classic coins'}`,
        );
        assertNoErrors(page);
      } finally {
        await page.close();
      }
    };
    await Promise.all(
      [true, false].flatMap((quarters) => SCREENS.map(([screen, controls]) => check(quarters, screen, controls))),
    );
  });

  test(`${width}x${height}: counting fits on screen`, async () => {
    const page = await openGame(app, { viewport: { width, height }, saved: counting });
    try {
      assert.deepEqual(
        await fitProblems(page, ['#talk', '.count__run', '#disp', '.keypad button', '.count__coin']),
        [],
      );
      const hidden = await page
        .locator('.count__groups')
        .evaluate((groups) => groups.scrollHeight - groups.clientHeight);
      assert.equal(hidden, 0, 'every row of coins shows without scrolling');
      assertNoErrors(page);
    } finally {
      await page.close();
    }
  });
}

// The lesson's fit is checked at every step in tutorial.test.mjs.

test('phones keep the one-column layout that scrolls', async () => {
  const page = await openGame(app, { viewport: { width: 390, height: 844 }, saved: playing(true) });
  try {
    const { sh, flex } = await page.evaluate(() => ({
      sh: document.documentElement.scrollHeight,
      flex: getComputedStyle(document.querySelector('.game')).display,
    }));
    assert.equal(flex, 'flex');
    assert.ok(sh > 844, 'the page is taller than the phone screen');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

for (const [width, height] of [
  [1280, 600],
  [1024, 600],
  [768, 1024],
]) {
  test(`${width}x${height}: the setup and results windows fit without scrolling`, async () => {
    const fits = (page) =>
      page.evaluate(() => {
        const d = document.getElementById('dialog');
        const r = d.getBoundingClientRect();
        return {
          label: d.getAttribute('aria-label'),
          inside: r.top >= 0 && r.bottom <= innerHeight,
          scrolls: d.scrollHeight > d.clientHeight + 1,
        };
      });
    let page = await openGame(app, { viewport: { width, height } });
    try {
      assert.deepEqual(await fits(page), { label: "Who's playing?", inside: true, scrolls: false });
    } finally {
      await page.close();
    }
    const done = makeState({
      mode: 'pig',
      phase: 'done',
      countP: 2,
      players: [player('You', false, 'qqqqqqqqqqqq', 300), player('Piggy', true, 'pppppppppppp', 12)],
    });
    page = await openGame(app, { viewport: { width, height }, saved: done });
    try {
      await page.locator('.results').waitFor();
      const r = await fits(page);
      assert.deepEqual(
        { inside: r.inside, scrolls: r.scrolls },
        { inside: true, scrolls: false },
        `results window (${r.label})`,
      );
      assertNoErrors(page);
    } finally {
      await page.close();
    }
  });
}
