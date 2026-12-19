// First load, the "Who's playing?" dialog, coin sets, sound and the toolbar.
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

test('first load shows the setup dialog with three modes and two coin sets', async () => {
  const page = await openGame(app);
  try {
    await page.locator('#overlay').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#dialog h2').textContent(), "Who's playing?");
    assert.equal(await page.locator('#dialog').getAttribute('aria-label'), "Who's playing?");
    assert.deepEqual(await page.locator('#dialog [data-act=mode]').evaluateAll((els) => els.map((e) => e.dataset.m)), [
      'solo',
      'pig',
      'two',
    ]);
    assert.equal(await page.locator('#dialog [data-act=coinset]').count(), 2);
    // Quarters is the default.
    assert.equal(await page.locator('[data-act=coinset][data-v="1"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('[data-act=coinset][data-v="0"]').getAttribute('aria-pressed'), 'false');
    assert.equal(await page.locator('#dialog [data-act=how]').count(), 1);
    // Focus starts on the first mode.
    assert.equal(await page.evaluate(() => document.activeElement?.dataset.m), 'solo');
    assert.match(await msg(page), /Learn how to play/);
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('a returning player who finished the lesson gets a different greeting', async () => {
  const page = await openGame(app, { storage: { 'coinroll-learned': 'true' } });
  try {
    assert.equal(await msg(page), 'Hi! Pick who is playing to start.');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('setup cannot be dismissed before the first game', async () => {
  const page = await openGame(app);
  try {
    assert.equal(await page.locator('#dialog .dialog__close').count(), 0, 'no close button');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#overlay').isHidden(), false, 'Escape does not close it');
    // Clicking the backdrop does nothing either.
    await page.mouse.click(5, 5);
    assert.equal(await page.locator('#overlay').isHidden(), false);
    // The game behind it is not started and can't be played.
    assert.equal((await state(page)).started, false);
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('focus is trapped inside the setup dialog', async () => {
  const page = await openGame(app);
  try {
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      assert.ok(
        await page.evaluate(() => document.getElementById('dialog').contains(document.activeElement)),
        `tab ${i}`,
      );
    }
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('Shift+Tab');
      assert.ok(
        await page.evaluate(() => document.getElementById('dialog').contains(document.activeElement)),
        `shift-tab ${i}`,
      );
    }
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('choosing the classic coin set updates the board and persists', async () => {
  const page = await openGame(app);
  try {
    await page.click('[data-act=coinset][data-v="0"]');
    assert.equal(await page.locator('[data-act=coinset][data-v="0"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('[data-act=coinset][data-v="1"]').getAttribute('aria-pressed'), 'false');
    assert.equal(await page.evaluate(() => localStorage.getItem('coinroll-quarters')), 'false');
    // The board behind the dialog follows the setting before a game starts.
    assert.equal(await page.locator('#tray .tray__coin').count(), 3);
    assert.equal(await page.locator('#tc-q').count(), 0);
    assert.deepEqual(
      await page.locator('#chart .chart__row').evaluateAll((r) => r.map((e) => e.getAttribute('aria-label'))),
      ['1: Penny', '2: Nickel', '3: Dime', '4: Penny', '5: Nickel', '6: Dime'],
    );
    await page.reload();
    await page.locator('#dialog [data-act=coinset]').first().waitFor();
    assert.equal(
      await page.locator('[data-act=coinset][data-v="0"]').getAttribute('aria-pressed'),
      'true',
      'remembered after reload',
    );
    await page.click('[data-act=coinset][data-v="1"]');
    assert.equal(await page.locator('#tray .tray__coin').count(), 4);
    assert.deepEqual(
      await page.locator('#chart .chart__row').evaluateAll((r) => r.map((e) => e.getAttribute('aria-label'))),
      ['1: Penny', '2: Nickel', '3: Dime', '4: Quarter', '5: Penny', '6: Nickel'],
    );
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('starting a game closes the dialog and greets per mode', async () => {
  const page = await openGame(app);
  try {
    const expect = {
      solo: "Let's collect coins! Tap the red Roll button.",
      pig: 'You go first! Tap the red Roll button.',
      two: 'Player 1 goes first! Tap the red Roll button.',
    };
    for (const mode of ['solo', 'pig', 'two']) {
      if (mode !== 'solo') await page.click('#new');
      await chooseGame(page, mode);
      assert.equal(await msg(page), expect[mode]);
      const s = await state(page);
      assert.equal(s.mode, mode);
      assert.equal(s.phase, 'roll');
      assert.equal(await page.locator('#roll').isEnabled(), true);
      assert.equal(await page.locator('#stage .spot').count(), 12);
      assert.equal(await page.locator('#stage .chip').count(), mode === 'solo' ? 0 : 2);
      assert.equal(await page.locator('.stage__left').textContent(), '12 rolls left');
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'roll');
    }
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('mid-game the setup dialog can be closed and warns that a new game ends this one', async () => {
  const page = await openGame(app);
  try {
    await chooseGame(page, 'solo');
    await humanTurn(page, 3);
    await page.click('#new');
    assert.match(await page.locator('#dialog .note').textContent(), /ends the one you are playing/);
    assert.equal(await page.locator('#dialog .dialog__close').count(), 1);
    await page.keyboard.press('Escape');
    await page.locator('#overlay').waitFor({ state: 'hidden' });
    assert.equal((await state(page)).players[0].coins.filter(Boolean).length, 1, 'game kept');
    await page.click('#new');
    await page.click('#dialog .dialog__close');
    await page.locator('#overlay').waitFor({ state: 'hidden' });
    assert.equal((await state(page)).players[0].coins.filter(Boolean).length, 1, 'game kept');
    // Rolling is blocked while a dialog is open.
    await page.click('#new');
    await page.evaluate(() => window.__game.roll());
    assert.equal((await state(page)).phase, 'roll');
    // Picking a mode starts over.
    await page.click('#dialog [data-m=two]');
    const s = await state(page);
    assert.equal(s.mode, 'two');
    assert.equal(s.players[0].coins.filter(Boolean).length, 0);
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('changing the coin set mid-game applies to the next game only', async () => {
  const page = await openGame(app);
  try {
    await chooseGame(page, 'solo', true);
    await page.click('#new');
    await page.click('[data-act=coinset][data-v="0"]');
    // Dialog stays open and is still closable.
    assert.equal(await page.locator('#dialog .dialog__close').count(), 1);
    await page.keyboard.press('Escape');
    assert.equal((await state(page)).quarters, true, 'current game keeps quarters');
    assert.equal(await page.locator('#tray .tray__coin').count(), 4);
    await page.click('#new');
    await page.click('#dialog [data-m=solo]');
    assert.equal((await state(page)).quarters, false);
    assert.equal(await page.locator('#tray .tray__coin').count(), 3);
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('sound toggle updates the button and persists across reloads', async () => {
  const page = await openGame(app);
  try {
    await chooseGame(page, 'solo');
    assert.equal(await page.locator('#sound').getAttribute('aria-pressed'), 'true');
    assert.match(await page.locator('#sound').textContent(), /Sound on/);
    await page.click('#sound');
    assert.equal(await page.locator('#sound').getAttribute('aria-pressed'), 'false');
    assert.match(await page.locator('#sound').textContent(), /Sound off/);
    assert.equal(await page.evaluate(() => localStorage.getItem('coinroll-sound')), 'false');
    await page.reload();
    await page.locator('#dialog .mode').first().waitFor();
    assert.equal(await page.locator('#sound').getAttribute('aria-pressed'), 'false', 'still off after reload');
    assert.match(await page.locator('#sound').textContent(), /Sound off/);
    await chooseGame(page, 'solo');
    await page.click('#sound');
    assert.equal(await page.locator('#sound').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.evaluate(() => localStorage.getItem('coinroll-sound')), 'true');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('with sound off nothing is spoken; with sound on messages are read aloud', async () => {
  const page = await openGame(app);
  try {
    await page.evaluate(() => {
      window.__spoken = [];
      speechSynthesis.speak = (u) => window.__spoken.push(u.text);
    });
    await chooseGame(page, 'solo');
    assert.deepEqual(await page.evaluate(() => window.__spoken), ["Let's collect coins! Tap the red Roll button."]);
    await page.click('#say-again');
    assert.equal(await page.evaluate(() => window.__spoken.length), 2);
    await page.click('#sound');
    await pushDice(page, 4);
    await page.click('#roll');
    await waitPhase(page, 'pick');
    await page.click('#say-again');
    assert.equal(await page.evaluate(() => window.__spoken.length), 2, 'silent when off');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('broken localStorage values fall back to defaults', async () => {
  const page = await openGame(app, {
    storage: { 'coinroll-sound': '"yes"', 'coinroll-quarters': '{bad json', 'coinroll-best': '"lots"' },
  });
  try {
    assert.equal(await page.locator('[data-act=coinset][data-v="1"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('#sound').getAttribute('aria-pressed'), 'true');
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});
