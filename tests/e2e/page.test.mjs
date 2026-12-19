// The page around the game: footer links, self-hosted font, security policy and untrusted names.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { assertNoErrors, chooseGame, makeState, openGame, player, startApp } from './helpers.mjs';

let app;
before(async () => {
  app = await startApp();
});
after(async () => {
  await app?.close();
});

test('the footer links open safely in a new tab and fit on every screen', async () => {
  for (const [width, height] of [
    [390, 844],
    [768, 1024],
    [1024, 600],
    [1920, 969],
  ]) {
    const page = await openGame(app, { viewport: { width, height } });
    try {
      await chooseGame(page, 'solo');
      const coffee = page.locator('.footer a', { hasText: 'Buy me a coffee' });
      assert.equal(await coffee.getAttribute('href'), 'https://buymeacoffee.com/webdev_guy');
      for (const link of await page.locator('.footer a').all()) {
        assert.equal(await link.getAttribute('target'), '_blank');
        assert.equal(await link.getAttribute('rel'), 'noopener noreferrer');
        await link.scrollIntoViewIfNeeded();
        const box = await link.boundingBox();
        assert.ok(box.height >= 24, `${width}x${height}: link is tall enough to tap`);
        assert.ok(box.x >= 0 && box.x + box.width <= width, `${width}x${height}: link is on screen sideways`);
        assert.ok(box.y >= 0 && box.y + box.height <= height + 0.5, `${width}x${height}: link is on screen`);
      }
      assertNoErrors(page);
    } finally {
      await page.close();
    }
  }
});

test('the self-hosted font loads', async () => {
  const page = await openGame(app);
  try {
    const status = await page.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts].map((f) => f.status);
    });
    assert.deepEqual(status, ['loaded']);
    assertNoErrors(page);
  } finally {
    await page.close();
  }
});

test('the security policy blocks injected scripts', async () => {
  const page = await openGame(app);
  try {
    await page.evaluate(() => {
      const script = document.createElement('script');
      script.textContent = 'window.__injected = true';
      document.body.append(script);
    });
    assert.equal(await page.evaluate(() => window.__injected), undefined);
    assert.ok(
      page.errors.some((e) => e.includes('Content Security Policy')),
      'the browser reports the block',
    );
  } finally {
    await page.close();
  }
});

test('markup in a restored player name is shown as text', async () => {
  const name = '<img src=x onerror=alert(1)>';
  for (const phase of ['roll', 'count', 'done']) {
    const saved = makeState({
      mode: 'two',
      phase,
      players: [
        player(name, false, 'qqqqqqqqqqqq', phase === 'done' ? 300 : null),
        player('Player 2', false, 'pppppppppppp', 12),
      ],
    });
    const page = await openGame(app, { saved });
    try {
      assert.equal(await page.locator('#stage img, #dialog img').count(), 0, phase);
      assert.ok((await page.locator('#stage').textContent()).includes(name), phase);
      assertNoErrors(page);
    } finally {
      await page.close();
    }
  }
});
