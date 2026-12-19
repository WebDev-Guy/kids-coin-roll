// Restoring a saved game through window.claude.hot (simulated reload), in every phase.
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
  makeState,
  player,
  pushDice,
} from './helpers.mjs';

let app;
before(async () => {
  app = await startApp();
});
after(async () => {
  await app?.close();
});

const filledCount = (s, i = 0) => s.players[i].coins.filter(Boolean).length;

test('roll: board, message and roll button come back', async () => {
  const saved = makeState({
    phase: 'roll',
    players: [player('You', false, 'qd.n')],
    msg: 'Super! Tap Roll again. 9 rolls left.',
    spins: 6,
  });
  const page = await openGame(app, { saved });
  try {
    assert.equal(await page.locator('#overlay').isHidden(), true, 'no setup dialog');
    assert.equal(await msg(page), 'Super! Tap Roll again. 9 rolls left.');
    assert.equal(await page.locator('.spot.is-full').count(), 3);
    assert.equal(await page.locator('#sp2').getAttribute('aria-label'), 'Empty circle');
    assert.equal(await page.locator('.stage__left').textContent(), '9 rolls left');
    assert.equal(await page.locator('#roll').isEnabled(), true);
    await humanTurn(page, 4);
    assert.equal(filledCount(await state(page)), 4);
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('rolling: the roll starts over', async () => {
  const saved = makeState({ phase: 'rolling', roll: 5, players: [player('You', false, 'p')] });
  const page = await openGame(app, { saved });
  try {
    const s = await state(page);
    assert.equal(s.phase, 'roll');
    assert.equal(await page.locator('#roll').isEnabled(), true);
    assert.equal(await page.locator('#rolled').textContent(), '');
    await humanTurn(page, 2);
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('pick: the roll and the wrong-pick glow come back', async () => {
  const saved = makeState({ phase: 'pick', roll: 3, wrong: 2, players: [player('You', false, 'pp')] });
  const page = await openGame(app, { saved });
  try {
    assert.equal(await page.locator('#rolled b').textContent(), '3');
    assert.deepEqual(await page.locator('.tray__coin.is-glowing').evaluateAll((e) => e.map((x) => x.id)), ['tc-d']);
    assert.equal(await page.locator('.chart__row.is-lit').count(), 1);
    assert.equal(await page.locator('#roll').isDisabled(), true);
    await page.click('#tc-d');
    await waitPhase(page, 'place');
    await page.locator('.spot:not(.is-full):not([disabled])').first().click();
    await waitPhase(page, 'roll');
    assert.equal(filledCount(await state(page)), 3);
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('place: the picked coin is ready to put down', async () => {
  const saved = makeState({ phase: 'place', roll: 4, picked: 'q', players: [player('You', false, 'p')] });
  const page = await openGame(app, { saved });
  try {
    assert.match(await page.locator('#tc-q').getAttribute('class'), /is-picked/);
    assert.equal(await page.locator('.spot:not([disabled])').count(), 11);
    await page.click('#sp5');
    await waitPhase(page, 'roll');
    const s = await state(page);
    assert.equal(s.players[0].coins[5], 'q');
    assert.equal(filledCount(s), 2);
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('pig: Piggy restarts its turn and places exactly one coin', async () => {
  const saved = makeState({
    mode: 'pig',
    phase: 'pig',
    turn: 1,
    roll: 2,
    players: [player('You', false, 'qq'), player('Piggy', true, 'n')],
  });
  const page = await openGame(app, { saved, dice: [4] });
  try {
    await waitState(page, (s) => s.turn === 0 && s.phase === 'roll', undefined, 10000);
    const s = await state(page);
    assert.equal(filledCount(s, 1), 2);
    assert.equal(s.players[1].coins.filter((c) => c === 'q').length, 1, 'Piggy rolled the scripted 4');
    assert.equal(await page.locator('#roll').isEnabled(), true);
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test("roll on Piggy's turn: Piggy plays", async () => {
  const saved = makeState({
    mode: 'pig',
    phase: 'roll',
    turn: 1,
    players: [player('You', false, 'q'), player('Piggy', true, '')],
  });
  const page = await openGame(app, { saved, dice: [1] });
  try {
    await waitState(page, (s) => s.turn === 0 && s.phase === 'roll', undefined, 10000);
    assert.equal(filledCount(await state(page), 1), 1);
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('count: taps, typed digits and helper numbers come back', async () => {
  const saved = makeState({
    phase: 'count',
    tally: [0, 1],
    entry: '5',
    hint: 2,
    countWrong: 1,
    players: [player('You', false, 'qqdnp')],
  });
  const page = await openGame(app, { saved });
  try {
    assert.equal(await page.locator('body').getAttribute('data-phase'), 'count');
    assert.equal(await page.locator('#run').textContent(), '50¢');
    assert.equal(await page.locator('#cc1 .badge').textContent(), '50');
    assert.equal(await page.locator('#disp').textContent(), '5¢');
    assert.equal(await page.locator('.count__sub').count(), 4);
    await keypad(page, 6); // 56 ≠ 66: second strike -> subtotals message
    assert.equal(
      await msg(page),
      'So close! Look at the red numbers. Each row shows how far you have counted. The last one is your total!',
    );
    await keypad(page, 66);
    await waitPhase(page, 'done');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('count during count-together: the count restarts for that player', async () => {
  const saved = makeState({
    phase: 'count',
    tally: [0, 1, 2],
    hint: 3,
    countWrong: 3,
    players: [player('You', false, 'qqd')],
  });
  const page = await openGame(app, { saved });
  try {
    const s = await state(page);
    assert.deepEqual(s.tally, []);
    assert.equal(s.hint, 0);
    assert.equal(s.countWrong, 0);
    assert.equal(await page.locator('.count__coin:not([disabled])').count(), 3);
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test("count during Piggy's count: Piggy counts again from the start", async () => {
  const saved = makeState({
    mode: 'pig',
    phase: 'count',
    countP: 1,
    tally: [0],
    players: [player('You', false, 'p', 1), player('Piggy', true, 'dd')],
  });
  const page = await openGame(app, { saved });
  try {
    await waitState(page, (s) => s.players[1].total === 20, undefined, 10000);
    await page.locator('#dialog .results').waitFor({ timeout: 10000 });
    assert.equal(await page.locator('#dialog h2').textContent(), 'Piggy wins this time!');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('count right after a correct answer: moves on to the next counter', async () => {
  const saved = makeState({
    mode: 'two',
    phase: 'count',
    countP: 0,
    players: [player('Player 1', false, 'q', 25), player('Player 2', false, 'd')],
  });
  const page = await openGame(app, { saved });
  try {
    await waitState(page, (s) => s.countP === 1);
    assert.equal(await page.locator('#stage h2').textContent(), "Count Player 2's money");
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('done: the results come back', async () => {
  const saved = makeState({
    mode: 'two',
    phase: 'done',
    countP: 1,
    players: [player('Player 1', false, 'q', 25), player('Player 2', false, 'd', 10)],
  });
  const page = await openGame(app, { saved });
  try {
    await page.locator('#dialog .results').waitFor();
    assert.equal(await page.locator('#dialog h2').textContent(), 'Player 1 wins!');
    assert.equal(await page.locator('.results__row').count(), 2);
    await page.click('[data-act=replay]');
    assert.equal((await state(page)).phase, 'roll');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('old-format snapshot (q, cw) restores with quarters', async () => {
  const saved = makeState({ phase: 'count', players: [player('You', false, 'qqqq')], cw: 1 });
  delete saved.quarters;
  delete saved.countWrong;
  saved.q = true;
  const page = await openGame(app, { saved });
  try {
    assert.equal((await state(page)).quarters, true);
    await keypad(page, 1); // second strike because cw was 1
    assert.equal(await page.locator('.count__sub').count(), 1);
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('garbage snapshots start fresh with the setup dialog', async () => {
  for (const saved of [
    null,
    5,
    'x',
    { started: true, players: 'x' },
    { started: false },
    makeState({ players: [player('You', false, 'zz')] }),
  ]) {
    const page = await openGame(app, { saved });
    try {
      await page.locator('#dialog [data-act=mode]').first().waitFor();
      assert.equal((await state(page)).started, false, JSON.stringify(saved));
      assertNoErrors(page);
    } finally {
      await page.close();
    }
  }
});

test('a host with no saved data starts fresh', async () => {
  const page = await openGame(app, { hot: true });
  try {
    await page.locator('#dialog [data-act=mode]').first().waitFor();
    assert.equal(await page.evaluate(() => typeof window.__snapshot), 'function', 'the game registers a snapshot');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('a real snapshot taken mid-game round-trips through a reload', async () => {
  const page = await openGame(app, { hot: true });
  let snap;
  try {
    await chooseGame(page, 'two', false);
    await humanTurn(page, 3, { quarters: false });
    await humanTurn(page, 2, { quarters: false });
    await pushDice(page, 6);
    await page.click('#roll');
    await waitPhase(page, 'pick');
    await page.click('#tc-p'); // one wrong pick
    snap = await page.evaluate(() => JSON.parse(JSON.stringify(window.__snapshot())));
    assertNoErrors(page);
  } finally {
    await page.close();
  }
  assert.equal(snap.S.phase, 'pick');
  const again = await openGame(app, { saved: snap.S });
  try {
    const s = await state(again);
    assert.equal(s.mode, 'two');
    assert.equal(s.quarters, false);
    assert.equal(s.turn, 0);
    assert.equal(s.roll, 6);
    assert.equal(s.wrong, 1);
    assert.deepEqual(
      s.players.map((p) => p.coins.filter(Boolean)),
      [['d'], ['n']],
    );
    assert.equal(await again.locator('.chip.is-on b').textContent(), 'Player 1');
    assert.equal(await msg(again), snap.S.msg);
    await again.click('#tc-d');
    await waitPhase(again, 'place');
    assertNoErrors(again);
  } finally {
    await again.close();
  }
});

/* ---------- Bugs ---------- */

/** Places a coin and grabs the snapshot in the same tick, i.e. during the short pause before the next turn. */
async function snapshotRightAfterPlacing(page, spot) {
  return page.evaluate((i) => {
    document.getElementById(`sp${i}`).click();
    return JSON.parse(JSON.stringify(window.__snapshot().S));
  }, spot);
}

test('reloading just after placing a coin must not give the same player another coin', async () => {
  const page = await openGame(app, { hot: true });
  let snap;
  try {
    await chooseGame(page, 'two');
    await pushDice(page, 4);
    await page.click('#roll');
    await waitPhase(page, 'pick');
    await page.click('#tc-q');
    await waitPhase(page, 'place');
    snap = await snapshotRightAfterPlacing(page, 0);
  } finally {
    await page.close();
  }
  assert.equal(snap.phase, 'place');
  assert.equal(snap.picked, null, 'coin already placed when the snapshot was taken');
  const again = await openGame(app, { saved: snap });
  try {
    await again.waitForTimeout(500);
    const s = await state(again);
    assert.equal(s.turn, 1, "it should be Player 2's turn");
    assert.equal(s.phase, 'roll');
    assertNoErrors(again);
  } finally {
    await again.close();
  }
});

test('reloading just after the last coin must not leave the game stuck', async () => {
  const saved = makeState({ phase: 'place', roll: 3, picked: 'd', players: [player('You', false, 'qqqqqqqqqqq')] });
  const page = await openGame(app, { hot: true, saved });
  let snap;
  try {
    snap = await snapshotRightAfterPlacing(page, 11);
  } finally {
    await page.close();
  }
  assert.equal(snap.players[0].coins.filter(Boolean).length, 12);
  const again = await openGame(app, { saved: snap });
  try {
    // Expected: straight on to counting. Actual: asked to pick a coin with no empty circle left.
    await waitPhase(again, 'count', 3000);
    assertNoErrors(again);
  } finally {
    await again.close();
  }
});

test('a snapshot with a fractional countP does not break the page', async () => {
  const saved = makeState({ mode: 'two', countP: 0.5 });
  const page = await openGame(app, { saved, noWait: true });
  try {
    assertNoErrors(page);
    assert.ok(await page.locator('#stage').evaluate((e) => e.innerHTML !== ''), 'game rendered');
  } finally {
    await page.close();
  }
});

test('a snapshot with a fractional turn does not break the page', async () => {
  const saved = makeState({ mode: 'two', turn: 0.5 });
  const page = await openGame(app, { saved, noWait: true });
  try {
    assertNoErrors(page);
    assert.ok(await page.locator('#stage').evaluate((e) => e.innerHTML !== ''), 'game rendered');
  } finally {
    await page.close();
  }
});

test('a snapshot with a fractional tally index does not break the page', async () => {
  const saved = makeState({ phase: 'count', tally: [1.5], players: [player('You', false, 'qqd')] });
  const page = await openGame(app, { saved, noWait: true });
  try {
    assertNoErrors(page);
    assert.equal(await page.locator('.count__coin').count(), 3, 'counting screen rendered');
  } finally {
    await page.close();
  }
});
