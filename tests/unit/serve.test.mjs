// The development server must only ever hand out files from dist/.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { resolveRequestPath, startServer } from '../../scripts/serve.mjs';

const root = resolve('some-dir', 'dist');

test('maps ordinary URLs to files inside the root', () => {
  assert.equal(resolveRequestPath('/', root), resolve(root, 'index.html'));
  assert.equal(resolveRequestPath('/js/main.js?v=1', root), resolve(root, 'js/main.js'));
});

test('refuses to leave the root', () => {
  for (const url of ['/..%2fpackage.json', '/%2e%2e%2f%2e%2e%2fsecret', '/..%2fdist-old%2fx.js', '/js%2f..%2f..%2fx']) {
    assert.equal(resolveRequestPath(url, root), null, url);
  }
});

test('refuses malformed URLs instead of throwing', () => {
  for (const url of ['/%', '/%E0%A4%A', '/a%00b', '//']) assert.equal(resolveRequestPath(url, root), null, url);
});

test('a malformed request gets a 400 and the server keeps running', async () => {
  const server = await startServer(0);
  try {
    const base = `http://localhost:${server.address().port}`;
    assert.equal((await fetch(`${base}/%`)).status, 400);
    assert.equal((await fetch(`${base}/missing.js`)).status, 404);
  } finally {
    await new Promise((ok) => server.close(ok));
  }
});
