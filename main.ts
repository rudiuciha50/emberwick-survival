// The hand-in for EMBERWICK: a static survival game a desktop browser runs straight from
// game/index.html. This program copies the game and its four screenshots beside the output
// directory the grader reads, then writes dossier.json — the summary a judge opens first —
// with the vendored make.fun library, and prints a readable refusal for every cap the entry
// would break rather than failing with one opaque line.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// On the grader's machine MAKEFUN_OUTPUT_DIR is unset and the output is /output.

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** The scorer's caps, as the kit states them: text bytes shape the dossier, the rest refuse early. */
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** checkShots: the four screenshots are the entry's face, so say so early if one is missing,
 *  too big for the gate, or not a PNG or JPEG at all, before copying anything. */
function checkShots(): string[] {
  const dir = join(here, 'screenshots');
  if (!existsSync(dir)) return ['screenshots/ is missing beside main.ts'];
  const problems: string[] = [];
  const names = readdirSync(dir).filter((name) => !name.startsWith('.')).sort();
  if (names.length < 3 || names.length > CAPS.screenshots.max) {
    problems.push(`screenshots/ holds ${names.length} images; the gate takes 3 or 4`);
  }
  for (const name of names) {
    const path = join(dir, name);
    const bytes = statSync(path).size;
    if (bytes > CAPS.screenshots.max_bytes) problems.push(`screenshots/${name}: ${bytes} bytes, over 256 KiB`);
    const head = readFileSync(path).subarray(0, 3);
    const png = head[0] === 0x89 && head[1] === 0x50;
    const jpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!png && !jpeg) problems.push(`screenshots/${name}: not a PNG or JPEG`);
  }
  return problems;
}

/** copyTree: game/ and screenshots/ go beside dossier.json, and nothing else does. */
function copyTree(name: string): void {
  const from = join(here, name);
  if (!existsSync(from)) throw new Error(`main.ts: ${name}/ is missing beside main.ts`);
  cpSync(from, join(out, name), { recursive: true });
}

function main(): void {
  const shotProblems = checkShots();
  if (shotProblems.length > 0) {
    for (const line of shotProblems) console.error(`main.ts: ${line}`);
    process.exitCode = 1;
    return;
  }
  mkdirSync(out, { recursive: true });
  copyTree('game');
  copyTree('screenshots');

  const gameDir = join(out, 'game');
  const files = countFiles(gameDir);
  console.log(`EMBERWICK hand-in: game/ copied (${files} files), screenshots/ copied to ${out}`);

  try {
    const dossier = buildDossier(out, CAPS);
    writeFileSync(join(out, 'dossier.json'), dossier);
    console.log(`dossier.json written (${Buffer.byteLength(dossier)} bytes)`);
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(`main.ts: no dossier.json written: buildDossier refused the entry`);
    console.error(`  ${err.message}`);
    console.error(`  the caps in force: ${JSON.stringify(CAPS)}`);
    process.exitCode = 1;
  }
}

/** countFiles: how many plain files sit under a directory, for the log line only. */
function countFiles(dir: string): number {
  let seen = 0;
  const stack = [dir];
  while (stack.length > 0) {
    const current = stack.pop() as string;
    const entries = readdirSync(current, { withFileTypes: true });
    for (const entry of entries) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) stack.push(path);
      else if (statSync(path).isFile()) seen += 1;
    }
  }
  return seen;
}

main();
