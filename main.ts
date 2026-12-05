// Radar-2 token radar — the program that hands the entry in.
//
// What it does, end to end:
//   1. loads the sealed DefiLlama snapshot (a file, or a directory holding
//      snapshot.json) from --input, defaulting to the grader's /input;
//   2. scores every protocol with the radar-2 model in lib/model.ts, which
//      ranks pre-token protocols by the value a token would carry if the
//      protocol's record stayed as it is;
//   3. writes the ranked board to board.json and the page's data to data.js;
//   4. mirrors this repo's dashboard/ and screenshots/ into the output;
//   5. writes dossier.json last, with the vendored make.fun library, so the
//      judge reads one self-contained summary of the whole hand-in.
//
// The output directory is --output, or MAKEFUN_OUTPUT_DIR when that is set,
// or /output inside the grader. Run locally with e.g.
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
// The program is deterministic: the same snapshot always produces the same
// bytes, so two runs can be diffed against each other.
//
// Node 22, standard library only. No network, no clock, no randomness.

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

// The repository root: this file lives there, so everything else is relative to it.
const ROOT = fileURLToPath(new URL('.', import.meta.url));

function die(message: string, code: number): never {
  process.stderr.write(`token radar: ${message}\n`);
  process.exit(code);
}

// Read one --flag from argv, in either `--flag value` or `--flag=value` form.
function flagValue(flag: string): string | undefined {
  const argv = process.argv;
  for (let i = 2; i < argv.length; i += 1) {
    const token = argv[i]!;
    if (token === `--${flag}` && i + 1 < argv.length) return argv[i + 1];
    if (token.startsWith(`--${flag}=`)) return token.slice(flag.length + 3);
  }
  return undefined;
}

// --- inputs -----------------------------------------------------------------

const givenInput = flagValue('input') ?? '/input';
const snapshotPath = givenInput.endsWith('.json') ? givenInput : join(givenInput, 'snapshot.json');
if (!existsSync(snapshotPath)) {
  die(
    `no snapshot at ${snapshotPath}: pass --input <snapshot.json|directory>, or mount the sealed /input`,
    2,
  );
}

const outDir = resolve(flagValue('output') ?? process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(snapshotPath, 'utf8'));
const { board, radar } = buildRadar(snapshot);
const refused = boardIssue(board, snapshot);
if (refused !== null) {
  die(`the model wrote a board the gate refuses: ${refused}`, 1);
}

// --- board and page data -----------------------------------------------------

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(outDir, 'data.js'), dataScript(radar));

// --- static files ------------------------------------------------------------

// Mirror every regular file of a repo directory into the output, skipping
// dotfiles, and report how many were copied.
function mirror(sourceDir: string, targetDir: string): number {
  if (!existsSync(sourceDir)) return 0;
  mkdirSync(targetDir, { recursive: true });
  let copied = 0;
  for (const entry of readdirSync(sourceDir)) {
    if (entry.startsWith('.')) continue;
    const from = join(sourceDir, entry);
    if (!statSync(from).isFile()) continue;
    copyFileSync(from, join(targetDir, entry));
    copied += 1;
  }
  return copied;
}

const pageFiles = mirror(join(ROOT, 'dashboard'), join(outDir, 'dashboard'));
const shotFiles = mirror(join(ROOT, 'screenshots'), join(outDir, 'screenshots'));

if (shotFiles < 3) {
  die(
    `screenshots/ holds ${shotFiles} image${shotFiles === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view`,
    1,
  );
}
const SHOT_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;
for (const shot of readdirSync(join(outDir, 'screenshots'))) {
  if (!SHOT_NAME.test(shot)) {
    die(`screenshots/${shot}: a name is letters, digits and . _ -, 1 to 128 characters`, 1);
  }
}

// --- dossier -----------------------------------------------------------------
//
// Written last on purpose: the scorer rebuilds it from this very output and
// compares the bytes, so it must see the finished directory.

const dossier = buildDossier(outDir, {
  text_max_bytes: 65_536,
  screenshots: { max: 4, max_bytes: 524_288 },
  dashboard: { max_files: 400, max_bytes: 4_194_304 },
});
writeFileSync(join(outDir, 'dossier.json'), dossier);

// --- report ------------------------------------------------------------------

process.stdout.write(
  `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ` +
    `${board.length} rows scored (${radar.early_size} early, ${radar.live_size} live set aside)\n` +
    `token radar: wrote ${join(outDir, 'board.json')}, ${join(outDir, 'data.js')}, ` +
    `${join(outDir, 'dashboard')} (${pageFiles} files), ${join(outDir, 'screenshots')} ` +
    `(${shotFiles} images) and ${join(outDir, 'dossier.json')}\n`,
);
