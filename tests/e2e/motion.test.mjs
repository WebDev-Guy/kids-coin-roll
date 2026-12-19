// Full-motion runs: the die animation, flying coins, shakes and confetti.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  startApp,
  openGame,
  assertNoErrors,
  chooseGame,
  state,
  msg,
  waitPhase,
  waitState,
  pushDice,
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

const force = { force: true }; // infinite CSS animations (nudging Roll button) never look "stable"

test('full motion: roll animation, wrong-pick shake, flying coin, then the next turn', async () => {
  const page = await openGame(app, { motion: 'no-preference' });
  try {
    assert.equal(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), false);
    await chooseGame(page, 'solo');
    assert.match(await page.locator('#roll').getAttribute('class'), /is-ready/);
    await pushDice(page, 6);
    const t0 = Date.now();
    await page.click('#roll', force);
    assert.equal((await state(page)).phase, 'rolling');
    assert.match(await page.locator('#scene').getAttribute('class'), /is-hopping/);
    const cube = await page.locator('#cube').getAttribute('style');
    assert.doesNotMatch(cube, /transition: none/, 'cube animates');
    assert.match(cube, /rotateX\(720deg\) rotateY\(900deg\)/, 'two full spins onto face 6');
    assert.equal(await page.locator('#rolled').textContent(), '', 'number hidden while rolling');
    await waitPhase(page, 'pick');
    assert.ok(Date.now() - t0 >= 1000, 'the roll takes about 1.25 s');
    // Wrong pick shakes the coin.
    await page.click('#tc-q', force);
    assert.ok(await page.locator('#tc-q').evaluate((e) => e.getAnimations().length > 0), 'shake animation running');
    await page.click('#tc-n', force);
    await waitPhase(page, 'place');
    // Placing sends a coin flying before it lands.
    await page.click('#sp3', force);
    assert.equal(await page.locator('.flyer').count(), 1, 'a coin is flying');
    assert.equal((await state(page)).players[0].coins[3], null, 'not landed yet');
    await waitState(page, (s) => s.players[0].coins[3] === 'n');
    assert.equal(await page.locator('.flyer').count(), 0, 'flyer removed');
    await waitPhase(page, 'roll');
    assert.match(await msg(page), /Tap Roll again\. 11 rolls left\./);
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('full motion: last coin, counting with confetti, results', async () => {
  const saved = makeState({ phase: 'roll', players: [player('You', false, 'qqqqqqqqqqq')] });
  const page = await openGame(app, { motion: 'no-preference', saved });
  try {
    await pushDice(page, 1);
    await page.click('#roll', force);
    await waitPhase(page, 'pick');
    await page.click('#tc-p', force);
    await waitPhase(page, 'place');
    await page.click('#sp11', force);
    await waitPhase(page, 'count', 5000);
    for (let k = 0; k < 12; k++) await page.click(`#cc${k}`, force);
    assert.equal(await page.locator('#run').textContent(), '276¢');
    for (const d of '276') await page.click(`[data-act=key][data-k="${d}"]`, force);
    await page.click('[data-act=key][data-k=ok]', force);
    assert.ok((await page.locator('.confetti').count()) > 0, 'confetti for a correct answer');
    await waitPhase(page, 'done', 6000);
    await page.locator('#dialog .results').waitFor();
    assert.equal(await page.locator('#dialog h2').textContent(), 'You collected 276¢!');
    // Confetti cleans itself up.
    await page.waitForFunction(() => document.querySelectorAll('.confetti').length === 0, null, { timeout: 8000 });
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test("full motion: one of Piggy's turns", async () => {
  const saved = makeState({
    mode: 'pig',
    phase: 'roll',
    turn: 1,
    players: [player('You', false, 'q'), player('Piggy', true, '')],
  });
  const page = await openGame(app, { motion: 'no-preference', saved, dice: [3] });
  try {
    await waitPhase(page, 'rolling', 5000);
    await waitPhase(page, 'pig', 5000);
    assert.equal(await msg(page), 'I rolled a 3. 3 means a dime!');
    await page.locator('.flyer').waitFor({ timeout: 5000 });
    await waitState(page, (s) => s.turn === 0 && s.phase === 'roll', undefined, 8000);
    assert.deepEqual((await state(page)).players[1].coins.filter(Boolean), ['d']);
    assert.equal(await msg(page), 'Your turn! Tap Roll. 11 rolls left.');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('reduced motion: no flyers, shakes or confetti', async () => {
  const saved = makeState({ phase: 'count', players: [player('You', false, 'q')] });
  const page = await openGame(app, { saved });
  try {
    await page.click('[data-act=key][data-k="1"]');
    await page.click('[data-act=key][data-k=ok]');
    assert.equal(await page.locator('#disp').evaluate((e) => e.getAnimations().length), 0);
    await page.click('[data-act=key][data-k="2"]');
    await page.click('[data-act=key][data-k="5"]');
    await page.click('[data-act=key][data-k=ok]');
    assert.equal(await page.locator('.confetti').count(), 0);
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});
