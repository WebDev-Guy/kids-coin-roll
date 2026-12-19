// Copies everything that needs no compiling into dist/: the page, its icon and the self-hosted font.
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const FONT_PACKAGE = 'node_modules/@fontsource-variable/fredoka';

const FILES = {
  'src/index.html': 'dist/index.html',
  'src/favicon.svg': 'dist/favicon.svg',
  [`${FONT_PACKAGE}/files/fredoka-latin-wght-normal.woff2`]: 'dist/fonts/fredoka.woff2',
  // The font's licence (SIL OFL 1.1) has to travel with it.
  [`${FONT_PACKAGE}/LICENSE`]: 'dist/fonts/LICENSE.txt',
};

for (const [from, to] of Object.entries(FILES)) {
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(from, to);
  console.log(`copied ${from} -> ${to}`);
}
