#!/usr/bin/env node
/**
 * Serves the frozen Stable Playtest build (`dist-stable/`) on http://127.0.0.1:5174/.
 * Completely isolated from the live Dev HMR server on :5173 so Save States never collide.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const distStableIndex = join(process.cwd(), 'dist-stable', 'index.html');
if (!existsSync(distStableIndex)) {
  console.error('\n[stable] No frozen build found in dist-stable/.');
  console.error('[stable] Run `npm.cmd run promote:stable` first to create a Stable snapshot.\n');
  process.exit(1);
}

const viteCli = join(process.cwd(), 'node_modules', 'vite', 'bin', 'vite.js');

const child = spawn(
  process.execPath,
  [viteCli, 'preview', '--host', '127.0.0.1', '--port', '5174', '--strictPort'],
  {
    stdio: 'inherit',
    env: {
      ...process.env,
      VITE_APP_CHANNEL: 'stable',
      VITE_OUT_DIR: 'dist-stable',
    },
  }
);

child.on('exit', (code) => {
  process.exit(code ?? 0);
});
