// The counting phase: tapping coins, keypad and keyboard entry, feedback levels and hints.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  startApp,
  openGame,
  assertNoErrors,
  state,
  msg,
  waitPhase,
  waitState,
  keypad,
  tapAll,
  makeState,
  player,
} from './helpers.mjs';

let app;
before(async () => {
  app = await startApp();
});
after(async () => {
  await app?.close();
});

// Sorted: q q d d d n n n p p p p = 99¢
const COINS = 'pnqdpdnqpdnp';
const TOTAL = 99;
const RUN = [25, 50, 60, 70, 80, 85, 90, 95, 96, 97, 98, 99];
const solo = (extra = {}, coins = COINS, quarters = true) =>
  makeState({ mode: 'solo', quarters, phase: 'count', players: [player('You', false, coins)], ...extra });
const disp = (page) => page.locator('#disp').textContent();
const badges = (page) =>
  page.locator('.count__coin').evaluateAll((els) => els.map((e) => e.querySelector('.badge')?.textContent ?? null));

test('counting screen layout: rows biggest first with skip-count labels', async () => {
  const page = await openGame(app, { saved: solo() });
  try {
    assert.equal(await page.locator('body').getAttribute('data-phase'), 'count');
    assert.deepEqual(await page.locator('.count__label > span:first-child').allTextContents(), [
      '2 Quarters · count by 25s',
      '3 Dimes · count by tens',
      '3 Nickels · count by fives',
      '4 Pennies · count by ones',
    ]);
    assert.equal(await page.locator('.count__coin').count(), 12);
    assert.deepEqual(
      await page.locator('.count__coin').evaluateAll((e) => e.map((x) => x.id)),
      Array.from({ length: 12 }, (_, k) => `cc${k}`),
    );
    assert.equal(await page.locator('#run').textContent(), '0¢');
    assert.equal(await disp(page), '?¢');
    assert.equal(await page.locator('.count__sub').count(), 0, 'no subtotals yet');
    assert.equal(await page.locator('.keypad button').count(), 12);
    // The die, coin bank and chart step aside while counting.
    for (const sel of ['.die-panel', '.tray-panel', '.chart-panel'])
      assert.equal(await page.locator(sel).isVisible(), false, sel);
    const one = await openGame(app, { saved: solo({}, 'q') });
    try {
      assert.deepEqual(await one.locator('.count__label > span:first-child').allTextContents(), [
        '1 Quarter · count by 25s',
      ]);
    } finally {
      await one.close();
    }
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('tapping coins shows running totals in tap order', async () => {
  const page = await openGame(app, { saved: solo() });
  try {
    await page.click('#cc0');
    assert.equal(await page.locator('#run').textContent(), '25¢');
    // Accessible name comes from visible text (coin name + badge), so it matches what's on screen.
    assert.equal(await page.locator('#cc0 .sr-only').textContent(), 'Quarter, counted:');
    assert.equal(await page.locator('#cc0 .badge').textContent(), '25');
    assert.match(await page.locator('#cc0').getAttribute('class'), /is-done/);
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'cc1', 'focus moves to the next coin');
    // Tapping a counted coin again changes nothing.
    await page.click('#cc0');
    assert.deepEqual((await state(page)).tally, [0]);
    // Out of order is allowed: the running total follows the taps.
    await page.click('#cc11');
    assert.equal(await page.locator('#run').textContent(), '26¢');
    assert.equal(await page.locator('#cc11 .badge').textContent(), '26');
    for (let k = 1; k < 11; k++) await page.click(`#cc${k}`);
    assert.equal(await page.locator('#run').textContent(), '99¢');
    assert.deepEqual(await badges(page), ['25', '51', '61', '71', '81', '86', '91', '96', '97', '98', '99', '26']);
    await page.waitForFunction(() => document.getElementById('msg').textContent.startsWith('You counted all'), null, {
      timeout: 3000,
    });
    assert.equal(await msg(page), 'You counted all your coins! Type the total and tap the check.');
    assert.equal(
      await page.evaluate(() => document.activeElement?.closest('.keypad') !== null),
      true,
      'focus moves to the keypad',
    );
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('in-order taps give the skip-counting sequence', async () => {
  const page = await openGame(app, { saved: solo() });
  try {
    await tapAll(page);
    assert.deepEqual(await badges(page), RUN.map(String));
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('keypad: digits, erase, 3-digit limit and leading zero', async () => {
  const page = await openGame(app, { saved: solo() });
  try {
    await keypad(page, '0', false);
    assert.equal(await disp(page), '0¢');
    await keypad(page, '07', false);
    assert.equal(await disp(page), '7¢', 'leading zero dropped');
    await keypad(page, '89', false);
    assert.equal(await disp(page), '789¢');
    await keypad(page, '5', false);
    assert.equal(await disp(page), '789¢', 'max 3 digits');
    await page.click('[data-act=key][data-k=del]');
    assert.equal(await disp(page), '78¢');
    for (let i = 0; i < 4; i++) await page.click('[data-act=key][data-k=del]');
    assert.equal(await disp(page), '?¢');
    assert.equal(await page.locator('[data-k=del]').getAttribute('aria-label'), 'Erase');
    assert.equal(await page.locator('[data-k=ok]').getAttribute('aria-label'), 'Check my answer');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('keyboard: digits, Backspace and Enter', async () => {
  const page = await openGame(app, { saved: solo() });
  try {
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.type('9a9-1');
    assert.equal(await disp(page), '991¢', 'non-digits ignored');
    await page.keyboard.press('Backspace');
    assert.equal(await disp(page), '99¢');
    await page.keyboard.press('Enter');
    assert.equal(await msg(page), `Yes! ${TOTAL}¢ is right. Great counting!`);
    await waitPhase(page, 'done');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('keyboard: Enter presses the focused keypad button; with nothing focused it checks the answer', async () => {
  const page = await openGame(app, { saved: solo() });
  try {
    await tapAll(page); // focus ends on the keypad's first button ("1")
    assert.equal(await page.evaluate(() => document.activeElement?.dataset.k), '1');
    await page.keyboard.press('Enter');
    assert.equal((await state(page)).entry, '1', 'Enter on the "1" key types 1');
    await page.keyboard.press('Backspace');
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.type('99');
    await page.keyboard.press('Enter');
    assert.equal((await state(page)).players[0].total, TOTAL);
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('checking with nothing typed asks for a number and is not counted as wrong', async () => {
  const page = await openGame(app, { saved: solo() });
  try {
    await page.click('[data-act=key][data-k=ok]');
    assert.equal(await msg(page), 'Use the number buttons to type how much money you have.');
    const s = await state(page);
    assert.equal(s.countWrong, 0);
    assert.equal(s.hint, 0);
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('partly tapped coins: typing the running total gets special feedback, not a strike', async () => {
  const page = await openGame(app, { saved: solo() });
  try {
    await page.click('#cc0');
    await page.click('#cc1');
    await keypad(page, 50);
    assert.equal(
      await msg(page),
      "You counted 50¢ so far, but some coins aren't counted yet. Tap the coins without a number!",
    );
    const s = await state(page);
    assert.equal(s.countWrong, 0);
    assert.equal(s.hint, 0);
    assert.equal(s.entry, '');
    assert.equal(await disp(page), '?¢');
    // A different wrong number after a partial tally is a normal strike.
    await keypad(page, 51);
    assert.match(await msg(page), /^Hmm, 51¢ isn't quite right\./);
    assert.equal((await state(page)).countWrong, 1);
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('wrong answers escalate: tip, subtotals, count together; then a correct answer', async () => {
  const page = await openGame(app, { saved: solo() });
  try {
    await keypad(page, 98);
    assert.equal(
      await msg(page),
      "Hmm, 98¢ isn't quite right. Start with the quarters: 25, 50. Then count on: dimes by tens, nickels by fives and pennies by ones.",
    );
    assert.equal(await disp(page), '?¢', 'entry cleared');
    assert.equal(await page.locator('.count__sub').count(), 0);

    await keypad(page, 100);
    assert.equal(
      await msg(page),
      'So close! Look at the red numbers. Each row shows how far you have counted. The last one is your total!',
    );
    assert.deepEqual(await page.locator('.count__sub').allTextContents(), [
      'Count to 50¢',
      'Count on to 80¢',
      'Count on to 95¢',
      'Count on to 99¢',
    ]);

    await keypad(page, 7);
    assert.equal(await msg(page), "Let's count together! Watch the coins.");
    // Piggy taps every coin in order.
    await waitState(page, (s) => s.tally.length === 12, undefined, 15000);
    await page.waitForFunction(
      () => document.getElementById('msg').textContent === 'The last number is your total. Type it in!',
      null,
      { timeout: 5000 },
    );
    assert.deepEqual(await badges(page), RUN.map(String));
    assert.equal(await page.locator('.count__sub').count(), 4, 'subtotals stay');
    // Still the player's job to type the total.
    assert.equal((await state(page)).players[0].total, null);
    await keypad(page, 99);
    assert.equal(await msg(page), 'Yes! 99¢ is right. Great counting!');
    assert.equal(await page.locator('.count__coin:not([disabled])').count(), 0, 'coins locked after a correct answer');
    assert.equal(await page.locator('.answer__display').textContent(), '99¢');
    assert.equal(await page.locator('.answer p').textContent(), 'Your total');
    await page.click('#hint');
    assert.equal(await msg(page), 'Great counting! Wait a moment.');
    await waitPhase(page, 'done');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('a fourth wrong answer counts together again', async () => {
  const page = await openGame(app, { saved: solo({ countWrong: 2, hint: 2 }) });
  try {
    await keypad(page, 5);
    assert.equal(await msg(page), "Let's count together! Watch the coins.");
    await waitState(page, (s) => s.tally.length === 12, undefined, 15000);
    await page.waitForFunction(
      () => document.getElementById('msg').textContent === 'The last number is your total. Type it in!',
      null,
      { timeout: 5000 },
    );
    await keypad(page, 6);
    assert.equal(await msg(page), "Let's count together! Watch the coins.");
    assert.equal((await state(page)).countWrong, 4);
    await waitState(page, (s) => s.tally.length === 0, undefined, 5000);
    await waitState(page, (s) => s.tally.length === 12, undefined, 15000);
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('input is ignored while Piggy counts together', async () => {
  const page = await openGame(app, { saved: solo({ countWrong: 2, hint: 2 }) });
  try {
    await keypad(page, 5);
    await waitState(page, (s) => s.tally.length >= 1, undefined, 5000);
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.type('99');
    await page.click('#cc11', { force: true });
    await page.click('[data-act=key][data-k=ok]', { force: true });
    const s = await state(page);
    assert.equal(s.entry, '');
    assert.equal(s.players[0].total, null);
    await waitState(page, (st) => st.tally.length === 12, undefined, 15000);
    assert.deepEqual((await state(page)).tally, [...Array(12).keys()], 'counted in order, no stray taps');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('the tip without quarters talks about dimes first', async () => {
  const page = await openGame(app, { saved: solo({}, 'ddnnpp', false) });
  try {
    await keypad(page, 1);
    assert.equal(
      await msg(page),
      "Hmm, 1¢ isn't quite right. Start with the dimes: 10, 20. Then count on: nickels by fives and pennies by ones.",
    );
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('hint button while counting: tip, subtotals, count together', async () => {
  const page = await openGame(app, { saved: solo() });
  try {
    await page.click('#hint');
    assert.equal(
      await msg(page),
      'Start with the quarters: 25, 50. Then count on: dimes by tens, nickels by fives and pennies by ones.',
    );
    assert.equal(await page.locator('.count__sub').count(), 0);
    await page.click('#hint');
    assert.equal(
      await msg(page),
      'Look at the red numbers. Each row shows how far you have counted. The last one is your total!',
    );
    assert.equal(await page.locator('.count__sub').count(), 4);
    await page.click('#hint');
    assert.equal(await msg(page), "Let's count together! Watch.");
    await waitState(page, (s) => s.tally.length === 12, undefined, 15000);
    await page.waitForFunction(
      () => document.getElementById('msg').textContent === 'The last number is your total. Type it in!',
      null,
      { timeout: 5000 },
    );
    // Hints don't count as wrong answers.
    assert.equal((await state(page)).countWrong, 0);
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('hint during count-together asks to wait', async () => {
  const page = await openGame(app, { saved: solo({ hint: 2 }) });
  try {
    await page.click('#hint');
    await waitState(page, (s) => s.tally.length >= 1, undefined, 5000);
    await page.click('#hint');
    assert.equal(await msg(page), "Watch me count with you! Then you'll type the total.");
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('a wrong answer after a hint keeps the higher help level', async () => {
  const page = await openGame(app, { saved: solo() });
  try {
    await page.click('#hint');
    await page.click('#hint'); // hint 2: subtotals showing
    await keypad(page, 1); // first wrong answer = tip, must not hide the subtotals
    assert.equal(await page.locator('.count__sub').count(), 4);
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

/* ---------- Bugs: stale timers ---------- */

test('the "you counted all your coins" prompt must not replace the praise after a quick correct answer', async () => {
  const page = await openGame(app, { saved: solo() });
  try {
    await tapAll(page);
    // Answer straight away (well within the game's 900 ms prompt delay).
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.type('99');
    await page.keyboard.press('Enter');
    await waitPhase(page, 'done');
    await page.waitForTimeout(1200);
    const m = await msg(page);
    assert.doesNotMatch(m, /Type the total/, `message after results: "${m}"`);
    assert.equal(m, 'You collected 99¢!');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('the keypad waits while counting together, and the next player is left alone', async () => {
  const saved = makeState({
    mode: 'two',
    phase: 'count',
    countWrong: 2,
    hint: 2,
    players: [player('Player 1', false, COINS), player('Player 2', false, 'qqqq')],
  });
  const page = await openGame(app, { saved });
  try {
    // The third wrong answer starts "count together"; an answer typed straight after is ignored until it ends.
    await page.evaluate(() => {
      const k = (d) => document.querySelector(`[data-act=key][data-k="${d}"]`).click();
      k('5');
      k('ok');
      k('9');
      k('9');
      k('ok');
    });
    assert.equal((await state(page)).players[0].total, null, 'input is paused while counting together');
    await page.waitForFunction(
      () => document.getElementById('msg').textContent === 'The last number is your total. Type it in!',
      null,
      { timeout: 15000 },
    );
    await keypad(page, TOTAL);
    assert.equal((await state(page)).players[0].total, TOTAL);
    await waitState(page, (s) => s.countP === 1, undefined, 10000);
    await page.waitForTimeout(3000);
    const s = await state(page);
    assert.deepEqual(s.tally, [], "Player 2's coins were not tapped for them");
    assert.notEqual(await msg(page), 'The last number is your total. Type it in!');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('Enter on a focused coin counts that coin (keyboard users)', async () => {
  const page = await openGame(app, { saved: solo() });
  try {
    // The game focuses the first coin when counting starts.
    await page.locator('#cc0').focus();
    await page.keyboard.press('Space');
    assert.deepEqual((await state(page)).tally, [0], 'Space works');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'cc1');
    await page.keyboard.press('Enter');
    assert.deepEqual(
      (await state(page)).tally,
      [0, 1],
      'Enter on a coin button should count it, not check an empty answer',
    );
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});
