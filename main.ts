// Emberwake — hand-in program for the make.fun best-survival-game bounty.
//
// The game itself is the static site in game/ (index.html plus ES modules, no
// build step, no network). This program copies game/ and screenshots/ into the
// output directory and writes dossier.json there with the kit's buildDossier,
// exactly the bytes the scorer rebuilds and compares.
//
// Run it locally the same way the grader does, with an output override:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The caps mirror the sealed gate: at most 4 screenshots of 256 KiB each,
// at most 993 entries and 48 MiB under game/, paths of at most 1,000 bytes,
// and the dossier's source text capped at 160 KiB.
const gateCaps: DossierCaps = {
  text_max_bytes: 163_840,
  screenshots: { max: 4, max_bytes: 262_144 },
  game_max_files: 993,
  game_max_bytes: 50_331_648,
  game_path_max_bytes: 1_000,
};

mkdirSync(outputDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });

const shotsSource = join(repoRoot, 'screenshots');
const shotsTarget = join(outputDir, 'screenshots');
mkdirSync(shotsTarget, { recursive: true });
if (existsSync(shotsSource)) {
  cpSync(shotsSource, shotsTarget, { recursive: true });
}

try {
  const dossier = buildDossier(outputDir, gateCaps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log(`emberwake: wrote dossier.json (${dossier.length} bytes) to ${outputDir}`);
} catch (err) {
  if (err instanceof DossierError) {
    // The gate would refuse this entry; say why in plain words and fail loudly
    // so a local run catches it long before a submission does.
    console.error(`emberwake: the dossier gate refuses this entry: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
