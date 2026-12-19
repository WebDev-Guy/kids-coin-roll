// Zero-dependency static file server for dist/ (ES modules don't load from file://).
// For local development and tests only.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../dist', import.meta.url));
const DEFAULT_PORT = Number(process.env.PORT) || 5173;

const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
};

/**
 * Maps a request URL to a file inside `root`.
 * Returns null when the URL is malformed or points outside `root`.
 */
export function resolveRequestPath(requestUrl, root = ROOT) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(requestUrl, 'http://localhost').pathname);
  } catch {
    return null;
  }
  if (pathname.includes('\0')) return null;
  const file = resolve(join(root, pathname === '/' ? 'index.html' : pathname));
  // The trailing separator matters: without it, a sibling such as "dist-old" would pass.
  return file.startsWith(resolve(root) + sep) ? file : null;
}

async function handleRequest(req, res) {
  const file = resolveRequestPath(req.url ?? '/');
  if (!file) {
    res.writeHead(400).end('Bad request');
    return;
  }
  try {
    const body = await readFile(file);
    res
      .writeHead(200, {
        'cache-control': 'no-store',
        'content-type': MIME_TYPES[extname(file)] ?? 'application/octet-stream',
        'x-content-type-options': 'nosniff',
      })
      .end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
}

/** Starts the server on this machine only (not reachable from the network). Port 0 picks a free port. */
export function startServer(port = DEFAULT_PORT) {
  const server = createServer(handleRequest);
  return new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(port, 'localhost', () => ok(server));
  });
}

// Run directly (`npm run serve`), rather than imported by watch.mjs or the tests.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = await startServer();
  console.log(`Serving dist/ at http://localhost:${server.address().port}`);
}
