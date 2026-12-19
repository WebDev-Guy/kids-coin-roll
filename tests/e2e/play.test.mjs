// Rolling, picking the coin from the chart, wrong picks, hints and placing.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  startApp,
  openGame,
  assertNoErrors,
  chooseGame,
  state,
  msg,
  humanTurn,
  pushDice,
  waitPhase,
} from './helpers.mjs';

let app;
before(async () => {
  app = await startApp();
});
after(async () => {
  await app?.close();
});

async function rollTo(page, die) {
  await pushDice(page, die);
  await page.click('#roll');
  await waitPhase(page, 'pick');
}

test('rolling shows the number and asks for the matching coin', async () => {
  const page = await openGame(app);
  try {
    await chooseGame(page, 'solo');
    await pushDice(page, 4);
    await page.click('#roll');
    // While rolling, the roll button and die are disabled.
    const s = await state(page);
    if (s.phase === 'rolling') {
      assert.equal(await page.locator('#roll').isDisabled(), true);
      assert.equal(await page.locator('#scene').isDisabled(), true);
    }
    await waitPhase(page, 'pick');
    assert.equal(await page.locator('#rolled b').textContent(), '4');
    assert.equal(await page.locator('#rolled').textContent(), 'You rolled 4');
    assert.equal(await msg(page), 'You rolled a 4! Find 4 on the coin chart, then tap that coin in the coin bank.');
    assert.equal(await page.locator('#roll').isDisabled(), true, 'cannot roll again before placing');
    for (const t of ['p', 'n', 'd', 'q']) assert.equal(await page.locator(`#tc-${t}`).isEnabled(), true);
    assert.equal(await page.locator('.chart__row.is-lit').count(), 0, 'chart not lit before a mistake or hint');
    assert.equal(await page.locator('.tray__coin.is-glowing').count(), 0);
    // Spots are not tappable before a coin is picked.
    assert.equal(await page.locator('.spot:not([disabled])').count(), 0);
    // The cube is turned to show face 4.
    assert.match(await page.locator('#cube').getAttribute('style'), /rotateX\(810deg\) rotateY\(720deg\)/);
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('a turn shows one screen at a time: roll, find the coin, put it in', async () => {
  const SCREENS = { roll: '.die-panel', coin: '.coin-panel', place: '#stage' };
  const page = await openGame(app);
  const assertStep = async (step, label) => {
    for (const [name, sel] of Object.entries(SCREENS))
      assert.equal(await page.locator(sel).isVisible(), name === step, `${sel} on the ${step} screen`);
    assert.equal(await page.locator('#steps [aria-current=step] span').textContent(), label);
  };
  try {
    await chooseGame(page, 'solo');
    await assertStep('roll', 'Roll');
    assert.equal(await page.locator('#strip svg.coin').count(), 0);
    await rollTo(page, 4);
    await assertStep('coin', 'Find the coin');
    assert.equal(await page.locator('#rolled .dface i').count(), 4, 'the rolled die comes along');
    await page.click('#tc-p');
    await assertStep('coin', 'Find the coin'); // a wrong coin stays here
    await page.click('#tc-q');
    await assertStep('place', 'Put it in');
    assert.equal(await page.locator('#held svg.coin--q').isVisible(), true, 'the picked coin comes along');
    await page.click('#sp3');
    await waitPhase(page, 'roll');
    await assertStep('roll', 'Roll');
    assert.equal(await page.locator('#strip svg.coin--q').count(), 1, 'the roll screen shows what was collected');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('the die itself can be tapped to roll', async () => {
  const page = await openGame(app);
  try {
    await chooseGame(page, 'solo');
    await pushDice(page, 2);
    await page.click('#scene');
    await waitPhase(page, 'pick');
    assert.equal(await page.locator('#rolled b').textContent(), '2');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('every die face maps to the right coin (quarters set)', async () => {
  const page = await openGame(app);
  try {
    await chooseGame(page, 'solo', true);
    const want = { 1: 'p', 2: 'n', 3: 'd', 4: 'q', 5: 'p', 6: 'n' };
    for (const d of [1, 2, 3, 4, 5, 6]) {
      await rollTo(page, d);
      await page.click(`#tc-${want[d]}`);
      await waitPhase(page, 'place');
      assert.equal((await state(page)).picked, want[d]);
      assert.equal(await page.locator(`#tc-${want[d]}`).getAttribute('class'), 'tray__coin is-picked');
      await page.locator('.spot:not(.is-full):not([disabled])').first().click();
      await waitPhase(page, 'roll');
    }
    assert.deepEqual((await state(page)).players[0].coins.slice(0, 6), ['p', 'n', 'd', 'q', 'p', 'n']);
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('every die face maps to the right coin (classic set) and there is no quarter', async () => {
  const page = await openGame(app);
  try {
    await chooseGame(page, 'solo', false);
    assert.equal(await page.locator('#tc-q').count(), 0);
    const want = { 1: 'p', 2: 'n', 3: 'd', 4: 'p', 5: 'n', 6: 'd' };
    for (const d of [1, 2, 3, 4, 5, 6]) await humanTurn(page, d, { quarters: false });
    assert.deepEqual((await state(page)).players[0].coins.slice(0, 6), Object.values(want));
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('first wrong coin: message and the chart row lights up, no glow yet', async () => {
  const page = await openGame(app);
  try {
    await chooseGame(page, 'solo');
    await rollTo(page, 4);
    await page.click('#tc-p');
    assert.equal(await msg(page), "Oops! That's a penny. You rolled 4. The chart shows which coin goes with 4.");
    const s = await state(page);
    assert.equal(s.phase, 'pick');
    assert.equal(s.wrong, 1);
    assert.deepEqual(
      await page.locator('.chart__row.is-lit').evaluateAll((r) => r.map((e) => e.getAttribute('aria-label'))),
      ['4: Quarter'],
    );
    assert.equal(await page.locator('.tray__coin.is-glowing').count(), 0);
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'tc-p', 'focus stays on the tapped coin');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('second wrong coin: the right coin glows; then the right coin moves on', async () => {
  const page = await openGame(app);
  try {
    await chooseGame(page, 'solo');
    await rollTo(page, 3);
    await page.click('#tc-n');
    await page.click('#tc-q');
    assert.equal(await msg(page), "That's a quarter. Look, the glowing coin is the dime! Tap it.");
    assert.deepEqual(await page.locator('.tray__coin.is-glowing').evaluateAll((e) => e.map((x) => x.id)), ['tc-d']);
    await page.click('#tc-p');
    assert.deepEqual(
      await page.locator('.tray__coin.is-glowing').evaluateAll((e) => e.map((x) => x.id)),
      ['tc-d'],
      'still glowing on 3rd miss',
    );
    await page.click('#tc-d');
    await waitPhase(page, 'place');
    assert.equal(await msg(page), 'Yes! 3 means a dime. Now tap an empty circle to put it in.');
    assert.equal(await page.locator('.tray__coin.is-glowing').count(), 0, 'glow gone once picked');
    assert.equal(await page.locator('.chart__row.is-lit').count(), 1);
    await page.locator('#sp5').click();
    await waitPhase(page, 'roll');
    // The next turn starts clean.
    await rollTo(page, 1);
    assert.equal((await state(page)).wrong, 0);
    assert.equal(await page.locator('.chart__row.is-lit').count(), 0);
    assert.equal(await page.locator('.tray__coin.is-glowing').count(), 0);
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('wrong-coin feedback in the classic set', async () => {
  const page = await openGame(app);
  try {
    await chooseGame(page, 'solo', false);
    await rollTo(page, 6);
    await page.click('#tc-n');
    await page.click('#tc-p');
    assert.deepEqual(await page.locator('.tray__coin.is-glowing').evaluateAll((e) => e.map((x) => x.id)), ['tc-d']);
    assert.deepEqual(
      await page.locator('.chart__row.is-lit').evaluateAll((r) => r.map((e) => e.getAttribute('aria-label'))),
      ['6: Dime'],
    );
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('placing a coin fills the tapped circle and counts down', async () => {
  const page = await openGame(app);
  try {
    await chooseGame(page, 'solo');
    await rollTo(page, 4);
    await page.click('#tc-q');
    await waitPhase(page, 'place');
    assert.equal(await page.locator('.board.is-placing').count(), 1);
    assert.equal(await page.locator('.spot:not([disabled])').count(), 12);
    // Coins in the bank are locked once one is picked.
    assert.equal(await page.locator('#tc-p').isDisabled(), true);
    await page.click('#sp7');
    await waitPhase(page, 'roll');
    assert.equal(await page.locator('#sp7').getAttribute('aria-label'), 'Quarter');
    assert.match(await page.locator('#sp7').getAttribute('class'), /is-full/);
    assert.equal(await page.locator('#sp7 svg.coin--q').count(), 1);
    assert.equal(await page.locator('.stage__left').textContent(), '11 rolls left');
    assert.match(await msg(page), /Tap Roll again\. 11 rolls left\.$/);
    assert.equal(await page.locator('#rolled').textContent(), '', 'last roll cleared');
    // A full circle can't be used again.
    await rollTo(page, 1);
    await page.click('#tc-p');
    await waitPhase(page, 'place');
    assert.equal(await page.locator('#sp7').isDisabled(), true);
    await page.evaluate(() => window.__game.place(7));
    assert.equal((await state(page)).players[0].coins[7], 'q', 'not overwritten');
    assert.equal((await state(page)).phase, 'place');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('the last roll says "Last roll!"', async () => {
  const page = await openGame(app);
  try {
    await chooseGame(page, 'solo');
    for (let i = 0; i < 11; i++) await humanTurn(page, 1);
    assert.equal(await page.locator('.stage__left').textContent(), '1 roll left');
    assert.match(await msg(page), /Last roll! Tap Roll\.$/);
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('hints while playing: roll, pick (two levels), place', async () => {
  const page = await openGame(app);
  try {
    await chooseGame(page, 'solo');
    await page.click('#hint');
    assert.equal(await msg(page), 'Tap the big red Roll button, or tap the die itself!');
    await rollTo(page, 2);
    await page.click('#hint');
    assert.equal(
      await msg(page),
      'You rolled 2. On the chart, find the die with 2 dots. It glows now. Which coin goes with it?',
    );
    assert.deepEqual(
      await page.locator('.chart__row.is-lit').evaluateAll((r) => r.map((e) => e.getAttribute('aria-label'))),
      ['2: Nickel'],
    );
    assert.equal(await page.locator('.tray__coin.is-glowing').count(), 0);
    await page.click('#hint');
    assert.equal(await msg(page), '2 means a nickel. Tap the glowing nickel in the coin bank!');
    assert.deepEqual(await page.locator('.tray__coin.is-glowing').evaluateAll((e) => e.map((x) => x.id)), ['tc-n']);
    await page.click('#tc-n');
    await waitPhase(page, 'place');
    await page.click('#hint');
    assert.equal(await msg(page), 'Tap any empty circle on your board. Any one you like!');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('hint while the die is rolling', async () => {
  // Full motion keeps the die rolling long enough to ask for a hint.
  const page = await openGame(app, { motion: 'no-preference' });
  try {
    await chooseGame(page, 'solo');
    await pushDice(page, 5);
    await page.click('#roll', { force: true });
    assert.equal((await state(page)).phase, 'rolling');
    await page.click('#hint', { force: true });
    assert.equal(await msg(page), 'The die is rolling. Watch where it lands!');
    await waitPhase(page, 'pick');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('a hint then a wrong pick: glow comes from either', async () => {
  const page = await openGame(app);
  try {
    await chooseGame(page, 'solo');
    await rollTo(page, 4);
    await page.click('#hint'); // level 1: chart lit
    await page.click('#tc-d'); // 1st wrong
    assert.equal(await page.locator('.tray__coin.is-glowing').count(), 0);
    assert.equal(await page.locator('.chart__row.is-lit').count(), 1);
    await page.click('#tc-n'); // 2nd wrong -> glow
    assert.deepEqual(await page.locator('.tray__coin.is-glowing').evaluateAll((e) => e.map((x) => x.id)), ['tc-q']);
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('input that does not belong to the phase is ignored', async () => {
  const page = await openGame(app);
  try {
    await chooseGame(page, 'solo');
    // Keypad keys and tally do nothing outside counting.
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press('5');
    await page.keyboard.press('Enter');
    await page.evaluate(() => {
      window.__game.key('5');
      window.__game.tally(0);
      window.__game.pick('p');
      window.__game.place(0);
    });
    const s = await state(page);
    assert.equal(s.phase, 'roll');
    assert.equal(s.entry, '');
    assert.deepEqual(s.players[0].coins, Array(12).fill(null));
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('a fast double tap on Roll rolls only once', async () => {
  const page = await openGame(app);
  try {
    await chooseGame(page, 'solo');
    await pushDice(page, 3, 6);
    await page.evaluate(() => {
      document.getElementById('roll').click();
      document.getElementById('roll').click();
      document.getElementById('scene').click();
    });
    await waitPhase(page, 'pick');
    assert.equal((await state(page)).roll, 3);
    assert.deepEqual(await page.evaluate(() => window.__rolls), [3]);
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('a fast double tap on a circle places only one coin', async () => {
  const page = await openGame(app);
  try {
    await chooseGame(page, 'solo');
    await rollTo(page, 4);
    await page.click('#tc-q');
    await waitPhase(page, 'place');
    await page.evaluate(() => {
      document.getElementById('sp0').click();
      document.getElementById('sp1').click();
    });
    await waitPhase(page, 'roll');
    assert.equal((await state(page)).players[0].coins.filter(Boolean).length, 1);
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});
