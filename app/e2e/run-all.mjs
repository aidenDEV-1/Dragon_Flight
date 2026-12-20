// Runs every browser check in sequence against the running dev server (npm run dev).
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const suites = ['weapon-powerups', 'ultimate', 'enemies', 'sniper', 'mines', 'boss-gunship', 'boss-waxball', 'boss-fortress', 'boss-cycle', 'dash', 'coins', 'finale', 'effects', 'combat', 'skins', 'shop', 'hof'];
const only = process.argv.slice(2);
let failed = 0;
for (const name of only.length ? only : suites) {
  console.log(`\n=== ${name} ===`);
  const r = spawnSync(process.execPath, [join(here, `${name}.mjs`)], { stdio: 'inherit' });
  if (r.status !== 0) failed += 1;
}
console.log(failed ? `\n${failed} suite(s) failed` : '\nall suites passed');
process.exit(failed ? 1 : 0);
