// Whole games in every mode, results, best score, "Play again" and "Change players".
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
  waitPhase,
  waitState,
  keypad,
  tapAll,
  sumDice,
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

const resultRows = (page) =>
  page.locator('#dialog .results__row').evaluateAll((rows) =>
    rows.map((r) => ({
      name: r.querySelector('.results__name').textContent,
      coins: r.querySelector('small').textContent,
      total: r.querySelector('.results__total').textContent,
      winner: r.classList.contains('is-winner'),
      crown: !!r.querySelector('.crown'),
    })),
  );

test('solo with quarters, played to the results', async () => {
  const page = await openGame(app);
  try {
    await chooseGame(page, 'solo', true);
    const dice = [4, 4, 4, 3, 3, 3, 2, 2, 2, 1, 1, 1];
    for (const d of dice) await humanTurn(page, d);
    await waitPhase(page, 'count');
    assert.equal(await page.locator('body').getAttribute('data-phase'), 'count');
    assert.equal(await msg(page), 'All 12 circles are full! Tap each coin to count. Start with the biggest coins.');
    assert.equal(await page.locator('#stage h2').textContent(), 'Count your money');
    await tapAll(page);
    assert.equal(await page.locator('#run').textContent(), `${sumDice(dice)}¢`);
    await keypad(page, sumDice(dice));
    assert.equal(await msg(page), 'Yes! 123¢ is right. Great counting!');
    await waitPhase(page, 'done');
    await page.locator('#dialog .results').waitFor();
    assert.equal(await page.locator('#dialog h2').textContent(), 'You collected 123¢!');
    assert.deepEqual(await resultRows(page), [
      { name: 'You', coins: '3 quarters, 3 dimes, 3 nickels, 3 pennies', total: '123¢', winner: false, crown: false },
    ]);
    assert.equal(await page.locator('#dialog .tut__big').count(), 0, 'no best-score line on the first game');
    assert.equal(await page.evaluate(() => localStorage.getItem('coinroll-best')), '123');
    assert.equal(await msg(page), 'You collected 123¢!');
    // Results can't be dismissed.
    assert.equal(await page.locator('#dialog .dialog__close').count(), 0);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#overlay').isVisible(), true);
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('solo with the classic coins, played to the results', async () => {
  const page = await openGame(app);
  try {
    await chooseGame(page, 'solo', false);
    const dice = [3, 6, 3, 6, 2, 5, 2, 5, 1, 4, 1, 4];
    for (const d of dice) await humanTurn(page, d, { quarters: false });
    await waitPhase(page, 'count');
    assert.equal(await page.locator('.count__row').count(), 3);
    assert.deepEqual(await page.locator('.count__label > span:first-child').allTextContents(), [
      '4 Dimes · count by tens',
      '4 Nickels · count by fives',
      '4 Pennies · count by ones',
    ]);
    await keypad(page, sumDice(dice, false));
    await waitPhase(page, 'done');
    await page.locator('#dialog .results').waitFor();
    assert.equal(await page.locator('#dialog h2').textContent(), 'You collected 64¢!');
    assert.equal((await resultRows(page))[0].coins, '4 dimes, 4 nickels, 4 pennies');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

/** Starts a solo game already in the counting phase. */
const soloCount = (coins, extra = {}) =>
  makeState({ mode: 'solo', phase: 'count', players: [player('You', false, coins)], ...extra });

test('solo best score: new best beats the stored one', async () => {
  const page = await openGame(app, { saved: soloCount('qqqqdddd'), storage: { 'coinroll-best': '50' } });
  try {
    await keypad(page, 140);
    await page.locator('#dialog .results').waitFor();
    assert.equal(await page.locator('#dialog .tut__big').textContent(), 'New best score! Your old best was 50¢.');
    assert.equal(await page.evaluate(() => localStorage.getItem('coinroll-best')), '140');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('solo best score: a lower score keeps the old best', async () => {
  const page = await openGame(app, { saved: soloCount('pppp'), storage: { 'coinroll-best': '200' } });
  try {
    await keypad(page, 4);
    await page.locator('#dialog .results').waitFor();
    assert.equal(await page.locator('#dialog .tut__big').textContent(), 'Your best is 200¢. Can you beat it?');
    assert.equal(await page.evaluate(() => localStorage.getItem('coinroll-best')), '200');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('solo best score: equal to the best is not a new best', async () => {
  const page = await openGame(app, { saved: soloCount('qqqq'), storage: { 'coinroll-best': '100' } });
  try {
    await keypad(page, 100);
    await page.locator('#dialog .results').waitFor();
    assert.equal(await page.locator('#dialog .tut__big').textContent(), 'Your best is 100¢. Can you beat it?');
    assert.equal(await page.evaluate(() => localStorage.getItem('coinroll-best')), '100');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('two players: turns alternate, both count, the winner is crowned', async () => {
  const page = await openGame(app);
  try {
    await chooseGame(page, 'two');
    const chip = () => page.locator('.chip.is-on b').textContent();
    assert.equal(await chip(), 'Player 1');
    assert.equal(await page.locator('#stage h2').textContent(), "Player 1's board");
    for (let r = 0; r < 12; r++) {
      await humanTurn(page, 4);
      if (r < 12) {
        const s = await state(page);
        if (s.phase === 'count') break;
        assert.equal(s.turn, 1, `after P1 turn ${r}`);
        assert.equal(await chip(), 'Player 2');
        assert.equal(await page.locator('#stage h2').textContent(), "Player 2's board");
        assert.equal(await page.locator('.chip.is-on').getAttribute('aria-current'), 'true');
        assert.equal(
          await msg(page),
          `Player 2, your turn! Tap Roll. ${12 - r === 1 ? 'Last roll!' : `${12 - r} rolls left.`}`,
        );
        assert.equal(await page.locator('.chip--p0 span').textContent(), `${r + 1}/12 coins`);
      }
      await humanTurn(page, 1);
      const s = await state(page);
      if (s.phase === 'count') break;
      assert.equal(s.turn, 0, `after P2 turn ${r}`);
      assert.equal(await chip(), 'Player 1');
      assert.equal(
        await msg(page),
        `Player 1, your turn! Tap Roll. ${11 - r === 1 ? 'Last roll!' : `${11 - r} rolls left.`}`,
      );
    }
    await waitPhase(page, 'count');
    const s = await state(page);
    assert.deepEqual(s.players[0].coins, Array(12).fill('q'));
    assert.deepEqual(s.players[1].coins, Array(12).fill('p'));
    assert.equal(await page.locator('#stage h2').textContent(), "Count Player 1's money");
    assert.equal(
      await msg(page),
      'Player 1, all 12 circles are full! Tap each coin to count. Start with the biggest coins.',
    );
    await keypad(page, 300);
    await waitState(page, (st) => st.countP === 1 && st.players[0].total === 300);
    assert.equal(await page.locator('#stage h2').textContent(), "Count Player 2's money");
    assert.equal(await page.locator('.chip--p0 span').textContent(), '300¢');
    assert.equal(
      await msg(page),
      'Player 2, all 12 circles are full! Tap each coin to count. Start with the biggest coins.',
    );
    await keypad(page, 12);
    await waitPhase(page, 'done');
    await page.locator('#dialog .results').waitFor();
    assert.equal(await page.locator('#dialog h2').textContent(), 'Player 1 wins!');
    assert.deepEqual(await resultRows(page), [
      { name: 'Player 1', coins: '12 quarters', total: '300¢', winner: true, crown: true },
      { name: 'Player 2', coins: '12 pennies', total: '12¢', winner: false, crown: false },
    ]);
    assert.equal(await msg(page), 'Player 1 wins! Player 1 has 300¢. Player 2 has 12¢.');
    assert.equal(await page.evaluate(() => localStorage.getItem('coinroll-best')), null, 'best score is solo only');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('two players: a tie crowns both', async () => {
  const saved = makeState({
    mode: 'two',
    phase: 'count',
    players: [player('Player 1', false, 'qdnp'), player('Player 2', false, 'nqpd')],
  });
  const page = await openGame(app, { saved });
  try {
    await keypad(page, 41);
    await waitState(page, (s) => s.countP === 1);
    await keypad(page, 41);
    await page.locator('#dialog .results').waitFor();
    assert.equal(await page.locator('#dialog h2').textContent(), "It's a tie!");
    const rows = await resultRows(page);
    assert.deepEqual(
      rows.map((r) => [r.winner, r.crown]),
      [
        [true, true],
        [true, true],
      ],
    );
    assert.equal(await msg(page), "It's a tie! Player 1 has 41¢. Player 2 has 41¢.");
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('two players: Player 2 can win', async () => {
  const saved = makeState({
    mode: 'two',
    phase: 'count',
    players: [player('Player 1', false, 'p'), player('Player 2', false, 'd')],
  });
  const page = await openGame(app, { saved });
  try {
    await keypad(page, 1);
    await waitState(page, (s) => s.countP === 1);
    await keypad(page, 10);
    await page.locator('#dialog .results').waitFor();
    assert.equal(await page.locator('#dialog h2').textContent(), 'Player 2 wins!');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('me vs Piggy: Piggy takes its own turns and counts itself', async () => {
  const page = await openGame(app);
  try {
    await chooseGame(page, 'pig');
    const spoken = [];
    // Piggy's screens go by quickly, so the page notes each one as it appears.
    await page.evaluate(() => {
      window.__screens = [];
      new MutationObserver(() => {
        const s = window.__game.state();
        const held = document.querySelector('#held svg') ? ' with coin' : '';
        const seen = `${document.body.dataset.step}${held}`;
        if (s.turn === 1 && window.__screens.at(-1) !== seen) window.__screens.push(seen);
      }).observe(document.getElementById('stage'), { childList: true });
    });
    for (let r = 0; r < 12; r++) {
      await humanTurn(page, 1); // human gets pennies
      if (r === 11) break;
      // Piggy's turn: queue Piggy's roll, watch its messages, controls stay locked.
      await page.evaluate(() => window.__dice.push(4));
      await waitState(page, (s) => s.turn === 1 || s.phase === 'count');
      if (r === 0) {
        assert.equal(await page.locator('.chip.is-on b').textContent(), 'Piggy');
        assert.equal(await page.locator('#stage h2').textContent(), "Piggy's board");
        assert.equal(await page.locator('#roll').isDisabled(), true);
        assert.equal(await page.locator('#scene').isDisabled(), true);
        await page.click('#hint');
        assert.equal(await msg(page), "It's Piggy's turn right now. Watch what Piggy does!");
        await waitPhase(page, 'pig');
        assert.equal(await page.locator('#rolled').textContent(), 'Piggy rolled 4');
        assert.equal(await msg(page), 'I rolled a 4. 4 means a quarter!');
        assert.deepEqual(
          await page.locator('.chart__row.is-lit').evaluateAll((e) => e.map((x) => x.getAttribute('aria-label'))),
          ['4: Quarter'],
        );
        assert.equal(await page.locator('.tray__coin:not([disabled])').count(), 0, 'coin bank locked');
        assert.equal(await page.locator('.spot:not([disabled])').count(), 0, 'board locked');
        // Clicking Roll during Piggy's turn does nothing.
        await page.evaluate(() => window.__game.roll());
      }
      await waitState(page, (s) => s.turn === 0 && s.phase === 'roll');
      spoken.push(await msg(page));
      if (r === 0)
        assert.deepEqual(
          await page.evaluate(() => window.__screens),
          ['roll', 'coin', 'place with coin', 'place'],
          'Piggy goes through the same three screens',
        );
      const s = await state(page);
      assert.equal(s.players[1].coins.filter(Boolean).length, r + 1, `Piggy has ${r + 1} coins`);
    }
    assert.equal(spoken[0], 'Your turn! Tap Roll. 11 rolls left.');
    // Piggy's last turn happens after the human's 12th.
    await page.evaluate(() => window.__dice.push(4));
    await waitPhase(page, 'count', 20000);
    const s = await state(page);
    assert.deepEqual(s.players[1].coins, Array(12).fill('q'));
    assert.equal(s.countP, 0, 'the human counts first');
    await keypad(page, 12);
    await waitState(page, (st) => st.countP === 1, undefined, 10000);
    assert.equal(await msg(page), 'My turn to count! Watch me.');
    assert.equal(await page.locator('#stage .keypad').count(), 0, 'no keypad for Piggy');
    assert.equal(await page.locator('.count__coin:not([disabled])').count(), 0, "Piggy's coins can't be tapped");
    await page.click('#hint');
    assert.equal(await msg(page), "It's Piggy's turn right now. Watch what Piggy does!");
    await waitState(page, (st) => st.players[1].total === 300, undefined, 20000);
    assert.equal(await msg(page), 'I have 300¢!');
    assert.equal(await page.locator('.count__coin.is-done').count(), 12, 'Piggy tapped every coin');
    await waitPhase(page, 'done', 10000);
    await page.locator('#dialog .results').waitFor();
    assert.equal(await page.locator('#dialog h2').textContent(), 'Piggy wins this time!');
    assert.deepEqual(
      (await resultRows(page)).map((r) => [r.name, r.total, r.winner]),
      [
        ['You', '12¢', false],
        ['Piggy', '300¢', true],
      ],
    );
    assert.equal(await msg(page), 'Piggy wins this time! You have 12¢. Piggy has 300¢.');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('me vs Piggy: "You win!"', async () => {
  const saved = makeState({
    mode: 'pig',
    phase: 'count',
    players: [player('You', false, 'qq'), player('Piggy', true, 'pp')],
  });
  const page = await openGame(app, { saved });
  try {
    await keypad(page, 50);
    await page.locator('#dialog .results').waitFor({ timeout: 15000 });
    assert.equal(await page.locator('#dialog h2').textContent(), 'You win!');
    assert.equal(await msg(page), 'You win! You have 50¢. Piggy has 2¢.');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('"Play again" restarts the same mode with an empty board', async () => {
  const saved = makeState({
    mode: 'two',
    phase: 'count',
    quarters: false,
    players: [player('Player 1', false, 'dddddddddddd'), player('Player 2', false, 'pppppppppppp')],
  });
  const page = await openGame(app, { saved, storage: { 'coinroll-quarters': 'false' } });
  try {
    await keypad(page, 120);
    await waitState(page, (s) => s.countP === 1);
    await keypad(page, 12);
    await page.locator('#dialog [data-act=replay]').click();
    await page.locator('#overlay').waitFor({ state: 'hidden' });
    const s = await state(page);
    assert.equal(s.mode, 'two');
    assert.equal(s.phase, 'roll');
    assert.equal(s.quarters, false);
    assert.ok(s.players.every((p) => p.coins.every((c) => c === null) && p.total === null));
    assert.equal(await page.locator('body').getAttribute('data-phase'), 'play');
    assert.equal(await page.locator('#stage .spot.is-full').count(), 0);
    assert.equal(await msg(page), 'Player 1 goes first! Tap the red Roll button.');
    await humanTurn(page, 3, { quarters: false });
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('"Change players" opens setup, which can\'t be dismissed, then starts the picked mode', async () => {
  const page = await openGame(app, { saved: soloCount('d') });
  try {
    await keypad(page, 10);
    await page.locator('#dialog [data-act=setup]').click();
    assert.equal(await page.locator('#dialog h2').textContent(), "Who's playing?");
    assert.equal(await page.locator('#dialog .dialog__close').count(), 0, 'no close button after a finished game');
    assert.equal(await page.locator('#dialog .note').count(), 0, 'no "ends the game" warning after a finished game');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#dialog h2').textContent(), "Who's playing?");
    await page.click('#dialog [data-m=pig]');
    await page.locator('#overlay').waitFor({ state: 'hidden' });
    const s = await state(page);
    assert.equal(s.mode, 'pig');
    assert.equal(s.players[1].name, 'Piggy');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});
