// Regression tests for issues found in exploratory QA (keyboard, focus, timing, phones, layout).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  startApp,
  openGame,
  assertNoErrors,
  state,
  msg,
  waitPhase,
  keypad,
  makeState,
  player,
  chooseGame,
} from './helpers.mjs';

let app;
before(async () => {
  app = await startApp();
});
after(async () => {
  await app?.close();
});

const counting = (extra = {}) =>
  makeState({ mode: 'solo', phase: 'count', players: [player('You', false, 'pnqdpdnqpdnp')], ...extra });

test('Enter on a toolbar button while counting opens it instead of checking the answer', async () => {
  const page = await openGame(app, { saved: counting() });
  try {
    await page.locator('#how').focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#dialog').getAttribute('aria-label'), 'How to play');
    assert.notEqual(await msg(page), 'Use the number buttons to type how much money you have.');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('after a wrong answer, focus stays on the keypad (not lost to the page)', async () => {
  const page = await openGame(app, { saved: counting() });
  try {
    await page.locator('[data-act=key][data-k="5"]').focus();
    await page.keyboard.press('Space');
    await page.locator('[data-act=key][data-k=ok]').focus();
    await page.keyboard.press('Space');
    assert.match(await msg(page), /^Hmm, 5¢/);
    assert.equal(await page.evaluate(() => document.activeElement?.dataset.k), 'ok');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('a quick second tap on ✓ keeps the help for the wrong answer', async () => {
  const page = await openGame(app, { saved: counting() });
  try {
    await keypad(page, 5);
    const help = await msg(page);
    assert.match(help, /^Hmm, 5¢/);
    await page.click('[data-act=key][data-k=ok]');
    assert.equal(await msg(page), help);
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('"New game" while a coin is flying starts the new game on player 1', async () => {
  const page = await openGame(app, { motion: 'no-preference', dice: [1] });
  try {
    await chooseGame(page, 'pig');
    await page.click('#roll');
    await waitPhase(page, 'pick');
    await page.click('#tc-p');
    await page.click('#sp0');
    // The coin is now in the air (700ms); start over.
    await page.click('#new');
    await page.click('#dialog [data-m=pig]');
    await page.waitForTimeout(2500);
    const s = await state(page);
    assert.equal(s.turn, 0, 'still player 1');
    assert.equal(s.players[0].coins.filter(Boolean).length, 0, 'the old coin did not land in the new game');
    assert.equal(s.phase, 'roll');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('Escape on the results dialog does nothing (no repeat celebration)', async () => {
  const saved = makeState({ mode: 'solo', phase: 'count', players: [player('You', false, 'pppppppppppp')] });
  const page = await openGame(app, { saved });
  try {
    await keypad(page, 12);
    await waitPhase(page, 'done');
    await page.waitForSelector('.results__row');
    const confettiBefore = await page.locator('.confetti').count();
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#overlay').isHidden(), false, 'results stay up');
    await page.waitForTimeout(100);
    assert.ok((await page.locator('.confetti').count()) <= confettiBefore, 'no new confetti');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('lesson opened from the results dialog returns to the results without celebrating again', async () => {
  const saved = makeState({ mode: 'solo', phase: 'done', players: [player('You', false, 'pppppppppppp', 12)] });
  const page = await openGame(app, { saved });
  try {
    await page.waitForSelector('.results__row');
    await page.click('#dialog [data-act=setup]');
    await page.click('#dialog [data-act=how]');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#dialog').getAttribute('aria-label'), "Who's playing?");
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('phone: after rolling, the coin bank is on screen and Piggy stays pinned at the top', async () => {
  const page = await openGame(app, { viewport: { width: 390, height: 844 }, dice: [3] });
  try {
    await chooseGame(page, 'solo');
    await page.click('#roll');
    await waitPhase(page, 'pick');
    await page.waitForTimeout(400);
    const inView = await page.evaluate(() => {
      const r = document.getElementById('tray').getBoundingClientRect();
      return r.top >= 0 && r.bottom <= innerHeight;
    });
    assert.ok(inView, 'coin bank visible');
    const talkTop = await page.evaluate(() => document.getElementById('talk').getBoundingClientRect().top);
    assert.ok(talkTop >= -1 && talkTop < 20, `speech bubble pinned (top ${talkTop})`);
    await page.click('#tc-d');
    await page.waitForTimeout(400);
    const spotVisible = await page.evaluate(() => {
      const r = document.querySelector('.spot:not(:disabled)').getBoundingClientRect();
      return r.top >= 0 && r.bottom <= innerHeight;
    });
    assert.ok(spotVisible, 'an empty circle is visible to tap');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('320px: the results totals stay inside their rows', async () => {
  const saved = makeState({
    mode: 'pig',
    phase: 'done',
    players: [player('You', false, 'qqqdddnnnppp', 123), player('Piggy', true, 'qqqdddnnnppp', 123)],
  });
  const page = await openGame(app, { saved, viewport: { width: 320, height: 700 } });
  try {
    await page.waitForSelector('.results__row');
    const overflow = await page.locator('.results__row').evaluateAll((rows) =>
      rows.map((r) => {
        const t = r.querySelector('.results__total').getBoundingClientRect();
        return t.right <= r.getBoundingClientRect().right + 0.5;
      }),
    );
    assert.deepEqual(overflow, [true, true]);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
      'no sideways scroll',
    );
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('"Say it again" with sound off explains that sound is off', async () => {
  const page = await openGame(app, { storage: { 'coinroll-sound': 'false' } });
  try {
    await chooseGame(page, 'solo');
    await page.click('#say-again');
    assert.equal(await msg(page), 'Sound is off. Tap the Sound button to hear me talk.');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('picking a coin set keeps keyboard focus on that choice', async () => {
  const page = await openGame(app);
  try {
    await page.locator('[data-act=coinset][data-v="0"]').focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement?.dataset.v), '0');
    assert.equal(await page.locator('[data-act=coinset][data-v="0"]').getAttribute('aria-pressed'), 'true');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});
