// Rebuilds TypeScript, SCSS and static files on change, and serves dist/.
import { spawn } from 'node:child_process';
import { watch } from 'node:fs';
import { startServer } from './serve.mjs';

// Windows can only start npx (a .cmd file) through a shell. Every command here is a fixed string.
const run = (command) => spawn(command, { stdio: 'inherit', shell: true });

const copyStatic = () => run('node scripts/copy-static.mjs');

copyStatic();
run('npx tsc -p tsconfig.json --watch --preserveWatchOutput');
run('npx sass --watch --no-source-map src/styles/main.scss:dist/styles.css');
for (const file of ['src/index.html', 'src/favicon.svg']) watch(file, copyStatic);

const server = await startServer();
console.log(`Watching src/ and serving dist/ at http://localhost:${server.address().port}`);
