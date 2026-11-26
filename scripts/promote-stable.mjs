#!/usr/bin/env node
/**
 * Promote the current verified Dev build to the frozen Stable Playtest channel (`dist-stable/`).
 *
 * - Runs `test:dag` + `tsc --noEmit` before building (refuses to overwrite Stable if broken).
 * - Builds with `VITE_APP_CHANNEL=stable` into `dist-stable/` (served on http://127.0.0.1:5174/).
 * - Existing save states on :5174 are completely preserved and auto-migrate on load.
 */
import { execFileSync, execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const isWin = process.platform === 'win32';
const npmBin = isWin ? 'npm.cmd' : 'npm';
const npxBin = isWin ? 'npx.cmd' : 'npx';

function runStep(label, command, envOverrides = {}) {
  console.log(`\n[promote:stable] ${label}...`);
  execSync(command, {
    stdio: 'inherit',
    env: { ...process.env, ...envOverrides },
  });
}

let commit = 'working-tree';
try {
  commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
  const dirty = execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim();
  if (dirty.length > 0) {
    commit += '-dirty';
  }
} catch {
  // Non-git environment fallback
}

const buildTime = new Date().toISOString();

runStep('Verifying crafting DAG invariants', `${npmBin} run test:dag`);
runStep('Type-checking TypeScript', `${npxBin} tsc --noEmit`);
runStep(
  `Building frozen STABLE snapshot (${commit}) -> dist-stable/`,
  `${npxBin} vite build`,
  {
    VITE_APP_CHANNEL: 'stable',
    VITE_OUT_DIR: 'dist-stable',
    VITE_BUILD_COMMIT: commit,
    VITE_BUILD_TIME: buildTime,
  }
);

const manifest = {
  channel: 'stable',
  commit,
  buildTime,
  port: 5174,
};
writeFileSync(join(process.cwd(), 'dist-stable', 'build-info.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');

console.log('\n================================================================');
console.log(`  FORGEGRID STABLE PROMOTED (${commit})`);
console.log(`  Timestamp : ${buildTime}`);
console.log(`  Output    : dist-stable/`);
console.log(`  Play URL  : http://127.0.0.1:5174/  (run: npm.cmd run stable)`);
console.log(`  Dev URL   : http://127.0.0.1:5173/  (run: npm.cmd run dev)`);
console.log('  Save states on :5174 are preserved & auto-migrated on reload.');
console.log('================================================================\n');
