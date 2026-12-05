// main.ts — SLINGSHOT HORIZON entrypoint (Node 22, standard library only).
//
// The hand-in program: it copies this repository's game/ (static files that
// play offline in a desktop browser) and screenshots/ (real renders of the
// game) into /output, then writes /output/dossier.json — the summary the AI
// judge reads — with the vendored make.fun library.
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Serve the game locally to play it: any static server over game/, e.g.
//   npx serve game   (or: python3 -m http.server --directory game 8080)
// then open http://localhost:8080 in desktop Chrome.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// 1. Ship the game exactly as it plays: every file under game/.
mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });

// 2. Ship the screenshots (3–4 renders; the first by name is the cover).
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// 3. The dossier: the judge's view of the game. Same caps the scorer uses —
// a refusal here is a refusal there, so fail loudly on a local run instead.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: DOSSIER_MAX_IMAGES, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error('dossier refused: ' + err.message);
  process.exit(1);
}
console.log('wrote ' + out + '/dossier.json (' + DOSSIER_MAX_BYTES + ' byte text cap, ' + DOSSIER_MAX_IMAGES + ' screenshots max)');
