// The 8-step "How to play" lesson.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  startApp,
  openGame,
  assertNoErrors,
  chooseGame,
  state,
  humanTurn,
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

const line = (page) => page.locator('#tut-line').textContent();
const next = (page) => page.locator('#tut-next');
const back = (page) => page.locator('#tut-back');
const stepLabel = (page) => page.locator('.tut__dots').getAttribute('aria-label');

async function openLesson(page) {
  // From the setup dialog if it is open, otherwise from the toolbar.
  await page.click((await page.locator('#overlay').isVisible()) ? '#dialog [data-act=how]' : '#how');
  await page.locator('#tut-next').waitFor();
}
/** Rolls the lesson die; the 9th value of the spin is the result. */
async function lessonRoll(page, face) {
  await pushDice(page, 1, 2, 3, 5, 6, 2, 3, 1, face);
  await page.click('#tdie');
  await page.waitForFunction(
    () => /^You rolled a \d/.test(document.getElementById('tut-line')?.textContent ?? ''),
    null,
    { timeout: 5000 },
  );
}

/** The lesson window fits inside the screen, so Next never needs scrolling to reach. */
async function assertFits(page) {
  const { top, bottom, h, step, hidden } = await page.evaluate(() => {
    const r = document.getElementById('dialog').getBoundingClientRect();
    return {
      top: r.top,
      bottom: r.bottom,
      h: innerHeight,
      hidden: document.getElementById('dialog').scrollHeight - document.getElementById('dialog').clientHeight,
      step: document.querySelector('.tut__dots')?.getAttribute('aria-label'),
    };
  });
  assert.ok(
    top >= 0 && bottom <= h,
    `${step}: the lesson fits the screen (${Math.round(top)}-${Math.round(bottom)} of ${h}px)`,
  );
  assert.ok(hidden <= 1, `${step}: nothing is cut off (${hidden}px)`);
}
async function fitsThenNext(page) {
  await assertFits(page);
  await next(page).click();
}

async function walk(page, quarters) {
  const coins = quarters ? ['p', 'n', 'd', 'q'] : ['p', 'n', 'd'];
  // Step 1
  assert.equal(await stepLabel(page), 'Step 1 of 8');
  assert.equal(
    await line(page),
    "Hi! I'm Piggy! Let's learn the coin game. You roll a die, collect coins, and count your money.",
  );
  assert.equal(await page.locator('.tut__body .tut__coins svg.coin').count(), coins.length);
  assert.equal(await back(page).isDisabled(), true);
  assert.equal(await next(page).isEnabled(), true);
  assert.equal(await next(page).textContent(), 'Next');
  assert.equal(await page.locator('.tut__dots i.is-on').count(), 1);
  await fitsThenNext(page);

  // Step 2: meet the coins
  assert.equal(await stepLabel(page), 'Step 2 of 8');
  assert.equal(await line(page), 'Meet the coins! Tap each coin to learn about it.');
  assert.equal(await page.locator('.tut__dots i.is-on').count(), 2);
  assert.deepEqual(await page.locator('[data-act=tut-meet]').evaluateAll((e) => e.map((x) => x.dataset.t)), coins);
  assert.equal(await page.locator('.tut__fact').textContent(), 'Tap every coin!');
  for (const [i, t] of coins.entries()) {
    assert.equal(await next(page).isDisabled(), true, `Next locked before coin ${t}`);
    await page.click(`#tm-${t}`);
    assert.match(await page.locator(`#tm-${t}`).getAttribute('class'), /is-right/);
    assert.match(
      await page.locator('.tut__fact').textContent(),
      new RegExp(`^This is a ${{ p: 'penny', n: 'nickel', d: 'dime', q: 'quarter' }[t]}\\.`),
    );
    if (i === 0) await page.click(`#tm-${t}`); // tapping twice is fine
  }
  assert.equal(await next(page).isEnabled(), true);
  await fitsThenNext(page);

  // Step 3: quiz
  assert.equal(await line(page), 'Quiz time! Which coin is worth 10 cents?');
  assert.deepEqual(
    await page.locator('[data-act=tut-quiz]').evaluateAll((e) => e.map((x) => x.dataset.t)),
    quarters ? ['n', 'd', 'p', 'q'] : ['n', 'd', 'p'],
  );
  assert.equal(await next(page).isDisabled(), true);
  await page.click('#tq-n');
  assert.equal(await line(page), "That's the nickel. It is worth 5 cents. Try again! Hint: it is the smallest coin.");
  assert.match(await page.locator('#tq-n').getAttribute('class'), /is-wrong/);
  assert.equal(await next(page).isDisabled(), true);
  await page.click('#tq-p');
  assert.equal(await line(page), "That's the penny. It is worth 1 cent. Try again! Hint: it is the smallest coin.");
  await page.click('#tq-d');
  assert.equal(
    await line(page),
    'Yes! The dime is worth 10 cents. It is tiny, but it is worth more than a penny or a nickel!',
  );
  assert.match(await page.locator('#tq-d').getAttribute('class'), /is-right/);
  await fitsThenNext(page);

  // Step 4: roll
  assert.equal(await line(page), 'First, roll the die. Tap the die!');
  assert.equal(await page.locator('.tut__big').textContent(), 'Tap the die to roll it.');
  assert.equal(await next(page).isDisabled(), true);
  const face = quarters ? 4 : 6;
  await lessonRoll(page, face);
  assert.equal(
    await line(page),
    `You rolled a ${face}! Count the dots with me: ${Array.from({ length: face }, (_, i) => i + 1).join(', ')}.`,
  );
  assert.equal(await page.locator('#tdie .dface i').count(), face, 'die shows the rolled face');
  assert.equal(await next(page).isEnabled(), true);
  await fitsThenNext(page);

  // Step 5: find the coin on the chart
  const want = quarters ? 'q' : 'd';
  assert.equal(
    await line(page),
    `Now find ${face} on the coin chart. Which coin goes with it? Tap that coin under the chart!`,
  );
  assert.deepEqual(
    await page.locator('.tut__chart .chart__row.is-lit').evaluateAll((e) => e.map((x) => x.getAttribute('aria-label'))),
    [`${face}: ${quarters ? 'Quarter' : 'Dime'}`],
  );
  assert.equal(await page.locator('.tut__chart .chart__row').count(), 6);
  assert.equal(await next(page).isDisabled(), true);
  await page.click('#tp-p');
  assert.equal(
    await line(page),
    `Oops, that's a penny. Look at the glowing row on the chart. Which coin goes with ${face}?`,
  );
  assert.match(await page.locator('#tp-p').getAttribute('class'), /is-wrong/);
  assert.equal(await next(page).isDisabled(), true);
  await page.click(`#tp-${want}`);
  assert.equal(await line(page), `Yes! ${face} means a ${quarters ? 'quarter' : 'dime'}. Great chart reading!`);
  await fitsThenNext(page);

  // Step 6: place
  assert.equal(await line(page), 'Put your coin in any empty circle. Tap a circle!');
  assert.equal(await page.locator('.tut__board .spot').count(), 4);
  for (const spot of await page.locator('.tut__board .spot').all()) {
    const { width, height } = await spot.boundingBox();
    assert.ok(width >= 44 && height >= 44, `circles are big enough to see and tap (${width}x${height})`);
  }
  assert.equal(await page.locator(`#theld svg.coin--${want}`).isVisible(), true, 'the coin to place is shown');
  assert.equal(await next(page).isDisabled(), true);
  await page.click('#tsp2');
  assert.equal(await line(page), 'Clink! Your coin is in the circle. Nice!');
  assert.equal(await page.locator(`#tsp2 svg.coin--${want}`).count(), 1);
  assert.equal(await page.locator('.tut__board .spot[disabled]').count(), 3, 'other circles locked');
  assert.equal(await page.locator('.tut__big').textContent(), 'Perfect! Every roll gives you one more coin.');
  await fitsThenNext(page);

  // Step 7: count, biggest first
  assert.equal(
    await line(page),
    quarters
      ? 'After 12 rolls, count your money! Biggest coins first. A quarter is 25. Then count on by tens for dimes, fives for nickels, and ones for pennies. Tap each coin.'
      : 'After 12 rolls, count your money! Biggest coins first. Dimes count by tens, fives for nickels, and ones for pennies. Tap each coin.',
  );
  const L = quarters ? ['q', 'd', 'n', 'p', 'p'] : ['d', 'd', 'n', 'p', 'p'];
  const run = quarters ? [25, 35, 40, 41, 42] : [10, 20, 25, 26, 27];
  assert.equal(await page.locator('[data-act=tut-tally]').count(), 5);
  assert.deepEqual(
    await page
      .locator('[data-act=tut-tally] svg')
      .evaluateAll((e) => e.map((x) => x.getAttribute('class').replace('coin coin--', ''))),
    L,
  );
  assert.equal(await next(page).isDisabled(), true);
  // A penny before the bigger coins is refused.
  await page.click('#tt4');
  assert.equal(await line(page), 'Count the biggest coins first!');
  assert.equal(await page.locator('#tt4 .badge').count(), 0);
  for (let k = 0; k < 5; k++) {
    await page.click(`#tt${k}`);
    assert.equal(await page.locator(`#tt${k} .badge`).textContent(), String(run[k]));
    if (k < 4)
      assert.match(await page.locator('.tut__body .count__run').textContent(), new RegExp(`Counted so far${run[k]}¢`));
    if (k === 0) {
      assert.equal(
        await line(page),
        await page.evaluate(() => document.getElementById('tut-line').textContent),
        'line reset',
      );
      await page.click('#tt0'); // second tap ignored
    }
  }
  assert.equal(await line(page), `You have ${run[4]}¢! ${run.join(', ')}. Great counting!`);
  assert.match(await page.locator('.tut__body .count__run').textContent(), new RegExp(`You have${run[4]}¢`));
  assert.equal(await next(page).isEnabled(), true);
  await fitsThenNext(page);

  // Step 8: wrap-up
  assert.equal(await stepLabel(page), 'Step 8 of 8');
  assert.equal(await page.locator('.tut__dots i.is-on').count(), 8);
  assert.equal(
    await line(page),
    `Take turns rolling. After 12 rolls, everyone counts. The player with the most money wins! Tip: ${quarters ? 'a 4 gets you a quarter, the best coin!' : 'a 3 or a 6 gets you a dime!'}`,
  );
  assert.equal(await next(page).textContent(), "Let's play!");
  assert.equal(await page.locator('.tut__big').textContent(), 'Stuck? Tap the Hint button any time.');
  await assertFits(page);
}

test('lesson with quarters: every step, gating and finish', async () => {
  const page = await openGame(app);
  try {
    await openLesson(page);
    assert.equal(await page.locator('#dialog').getAttribute('aria-label'), 'How to play');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'tut-next');
    await walk(page, true);
    await next(page).click();
    // Back to "Who's playing?" before a first game.
    await page.locator('#dialog [data-act=mode]').first().waitFor();
    assert.equal(await page.locator('#dialog h2').textContent(), "Who's playing?");
    assert.equal(await page.evaluate(() => localStorage.getItem('coinroll-learned')), 'true');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('the lesson fits a laptop screen at every step', async () => {
  const page = await openGame(app, { viewport: { width: 1280, height: 600 } });
  try {
    await openLesson(page);
    await walk(page, true);
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('lesson with the classic coins', async () => {
  const page = await openGame(app);
  try {
    await page.click('[data-act=coinset][data-v="0"]');
    await openLesson(page);
    await walk(page, false);
    await next(page).click();
    await page.locator('#dialog [data-act=mode]').first().waitFor();
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('lesson Back keeps progress and Next stays unlocked for finished steps', async () => {
  const page = await openGame(app);
  try {
    await openLesson(page);
    await next(page).click();
    for (const t of ['p', 'n', 'd', 'q']) await page.click(`#tm-${t}`);
    await next(page).click();
    assert.equal(await stepLabel(page), 'Step 3 of 8');
    await back(page).click();
    assert.equal(await stepLabel(page), 'Step 2 of 8');
    assert.equal(await line(page), 'Meet the coins! Tap each coin to learn about it.');
    assert.equal(await page.locator('.tut__coin.is-right').count(), 4, 'coins stay learned');
    assert.equal(await next(page).isEnabled(), true);
    await back(page).click();
    assert.equal(await stepLabel(page), 'Step 1 of 8');
    assert.equal(await back(page).isDisabled(), true);
    // Clicking a disabled Back via script does nothing.
    await page.evaluate(() => window.__game && document.getElementById('tut-back').click());
    assert.equal(await stepLabel(page), 'Step 1 of 8');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('lesson: feedback text is cleared when moving between steps', async () => {
  const page = await openGame(app);
  try {
    await openLesson(page);
    await next(page).click();
    for (const t of ['p', 'n', 'd', 'q']) await page.click(`#tm-${t}`);
    await next(page).click();
    await page.click('#tq-n');
    await back(page).click();
    await next(page).click();
    assert.equal(await line(page), 'Quiz time! Which coin is worth 10 cents?');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('lesson: re-rolling resets the later steps', async () => {
  const page = await openGame(app);
  try {
    await openLesson(page);
    await next(page).click();
    for (const t of ['p', 'n', 'd', 'q']) await page.click(`#tm-${t}`);
    await next(page).click();
    await page.click('#tq-d');
    await next(page).click();
    await lessonRoll(page, 3);
    await next(page).click();
    await page.click('#tp-d');
    assert.equal(await next(page).isEnabled(), true);
    await back(page).click();
    await lessonRoll(page, 1);
    await next(page).click();
    assert.equal(await page.locator('.tut__coin.is-right, .tut__coin.is-wrong').count(), 0, 'pick reset');
    assert.equal(await next(page).isDisabled(), true);
    assert.deepEqual(
      await page
        .locator('.tut__chart .chart__row.is-lit')
        .evaluateAll((e) => e.map((x) => x.getAttribute('aria-label'))),
      ['1: Penny'],
    );
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('lesson closes with × and with Escape; before a first game it returns to setup', async () => {
  const page = await openGame(app);
  try {
    await openLesson(page);
    await next(page).click();
    await page.click('#dialog .dialog__close');
    await page.locator('#dialog [data-act=mode]').first().waitFor();
    assert.equal(await page.locator('#dialog h2').textContent(), "Who's playing?");
    assert.equal(
      await page.evaluate(() => localStorage.getItem('coinroll-learned')),
      null,
      'not marked learned when closed early',
    );
    await openLesson(page);
    assert.equal(await stepLabel(page), 'Step 1 of 8', 'starts over');
    await page.keyboard.press('Escape');
    await page.locator('#dialog [data-act=mode]').first().waitFor();
    assert.equal(await page.locator('#dialog h2').textContent(), "Who's playing?");
    // The setup itself still can't be dismissed.
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#dialog h2').textContent(), "Who's playing?");
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('lesson opened mid-game uses the game coins and closes back to the game', async () => {
  const page = await openGame(app);
  try {
    await chooseGame(page, 'solo', false);
    await humanTurn(page, 3, { quarters: false });
    await openLesson(page);
    assert.equal(await page.locator('.tut__body .tut__coins svg.coin').count(), 3, 'classic game: 3 coins');
    await page.keyboard.press('Escape');
    await page.locator('#overlay').waitFor({ state: 'hidden' });
    const s = await state(page);
    assert.equal(s.phase, 'roll');
    assert.equal(s.players[0].coins[0], 'd');
    // Closing with × mid-game also goes straight back to the game.
    await openLesson(page);
    await page.click('#dialog .dialog__close');
    await page.locator('#overlay').waitFor({ state: 'hidden' });
    assert.equal((await state(page)).phase, 'roll');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('lesson: keyboard digits do not reach the game behind it', async () => {
  const page = await openGame(app, { saved: makeState({ phase: 'count', players: [player('You', false, 'qq')] }) });
  try {
    await openLesson(page);
    await page.keyboard.type('50');
    await page.keyboard.press('Escape');
    assert.equal((await state(page)).entry, '');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('lesson: focus is trapped and returns to the toolbar when it closes', async () => {
  const page = await openGame(app);
  try {
    await chooseGame(page, 'solo');
    await page.focus('#how');
    await page.keyboard.press('Enter');
    await page.locator('#tut-next').waitFor();
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press('Tab');
      assert.ok(await page.evaluate(() => document.getElementById('dialog').contains(document.activeElement)));
    }
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'how');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

/* ---------- Bugs ---------- */

test('pressing Back while the lesson die is still spinning must not put roll text on the quiz step', async () => {
  const page = await openGame(app, { motion: 'no-preference' });
  try {
    await openLesson(page);
    await next(page).click({ force: true });
    for (const t of ['p', 'n', 'd', 'q']) await page.click(`#tm-${t}`, { force: true });
    await next(page).click({ force: true });
    await page.click('#tq-d', { force: true });
    await next(page).click({ force: true });
    await pushDice(page, 1, 1, 1, 1, 1, 1, 1, 1, 5);
    await page.click('#tdie', { force: true });
    await back(page).click({ force: true }); // the spin lasts ~0.9 s
    assert.equal(await stepLabel(page), 'Step 3 of 8');
    await page.waitForTimeout(1500);
    assert.equal(await stepLabel(page), 'Step 3 of 8');
    assert.equal(await line(page), 'Quiz time! Which coin is worth 10 cents?');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('after a game, the lesson opened from "Change players" follows the coin set picked there', async () => {
  const page = await openGame(app, {
    saved: makeState({ phase: 'count', quarters: true, players: [player('You', false, 'q')] }),
  });
  try {
    await keypad(page, 25);
    await page.locator('#dialog [data-act=setup]').click();
    await page.click('[data-act=coinset][data-v="0"]'); // "3 coins"
    await page.click('#dialog [data-act=how]');
    await page.locator('#tut-next').waitFor();
    assert.equal(
      await page.locator('.tut__body .tut__coins svg.coin').count(),
      3,
      'lesson should show the 3 chosen coins, not quarters',
    );
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('closing the lesson opened from "Change players" returns to "Who\'s playing?", not the old results', async () => {
  const page = await openGame(app, { saved: makeState({ phase: 'count', players: [player('You', false, 'q')] }) });
  try {
    await keypad(page, 25);
    await page.locator('#dialog [data-act=setup]').click();
    await page.click('#dialog [data-act=how]');
    await page.locator('#tut-next').waitFor();
    await page.keyboard.press('Escape');
    await page.locator('#dialog h2').waitFor();
    assert.equal(await page.locator('#dialog h2').textContent(), "Who's playing?");
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test("Piggy's turn pauses while the lesson is open, and focus stays in the dialog", async () => {
  const saved = makeState({
    mode: 'pig',
    phase: 'roll',
    turn: 1,
    players: [player('You', false, 'q'), player('Piggy', true, '')],
  });
  const page = await openGame(app, { saved, dice: [2] });
  try {
    await openLesson(page);
    assert.ok(await page.evaluate(() => document.getElementById('dialog').contains(document.activeElement)));
    await page.waitForTimeout(3000);
    const s = await state(page);
    assert.equal(s.turn, 1, 'Piggy waits while the lesson is open');
    assert.equal(s.players[1].coins.filter(Boolean).length, 0);
    assert.ok(
      await page.evaluate(() => document.getElementById('dialog').contains(document.activeElement)),
      'focus stays in the lesson',
    );
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__game.state().turn === 0, null, { timeout: 10000 });
    assert.equal(
      (await state(page)).players[1].coins.filter(Boolean).length,
      1,
      'Piggy finished its turn after the lesson closed',
    );
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});
