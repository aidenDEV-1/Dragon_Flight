// Browser checks for the running dev server (npm run dev). See README "브라우저 검증".
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

/** Installed Chrome is driven directly (playwright-core does not download browsers). */
export const CHROME_PATH = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
export const BASE_URL = process.env.E2E_URL ?? 'http://localhost:5180/';
/** Screenshots go here (git-ignored). */
export const OUT = process.env.E2E_OUT ?? join(dirname(fileURLToPath(import.meta.url)), 'out');
mkdirSync(OUT, { recursive: true });
/**
 * Jump game time to `ms` and align the cycle clock to plain 180s cycles.
 * `prevMs` is the previous frame's time: pass a value just below the boss mark (cycle 0: 55s, later: 75s) to trigger that cycle's boss,
 * or leave it equal to `ms` to jump without crossing the boss mark.
 */
export function setTime(t, ms, prevMs = ms) {
  return t.game((s, a) => {
    const cycleOf = (x) => ({ cycle: Math.floor(x / 180000), inCycleMs: x % 180000 });
    s.run.elapsedMs = a.ms;
    s.cycleClock = { cycle: Math.floor(a.ms / 180000), startMs: Math.floor(a.ms / 180000) * 180000 };
    s.prevCycleTime = cycleOf(a.prevMs);
    return 1;
  }, { ms, prevMs });
}

export async function open() {
  const browser = await chromium.launch({ executablePath: CHROME_PATH, headless: true });
  const page = await browser.newPage({ viewport: { width: 720, height: 768 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(BASE_URL);
  await page.waitForFunction(() => window.__SKY_GAME__?.scene.isActive('Title'));
  const results = [];
  const api = {
    browser, page, errors, results,
    check: (name, ok, detail = '') => results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`),
    sleep: (ms) => page.waitForTimeout(ms),
    game: (fn, arg) => page.evaluate(`(() => { const s = window.__SKY_GAME__.scene.getScene('Game'); const arg = ${JSON.stringify(arg ?? null)}; return (${fn})(s, arg); })()`),
    start: async () => {
      await page.keyboard.press('Enter'); // title → how-to guide
      await page.waitForFunction(() => window.__SKY_GAME__.scene.getScene('Title').state === 'guide');
      await page.waitForTimeout(200); // past the guide's 150ms input guard
      await page.keyboard.press('Enter'); // guide → game
      await page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('Game') || window.__SKY_GAME__.scene.isActive('Loadout'));
      if (await page.evaluate(() => window.__SKY_GAME__.scene.isActive('Loadout'))) {
        await page.waitForTimeout(200); // past the window's input delay
        await page.keyboard.press('Enter'); // held items: start with the defaults (all on)
      }
      await page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('Game'));
      // bonus drops are random and the boss intro freezes time: both off by default so timing checks stay deterministic
      await page.evaluate(() => { const s = window.__SKY_GAME__.scene.getScene('Game'); s.run.nextBonusAtMs = Infinity; s.bossIntroMs = 0; s.powerCapOn = false; s.ultGuaranteeOn = false; s.finaleOn = false; s.meteorOn = false; s.ultIntroSeen = true; }); // P level caps off too: many checks set the weapon level directly // guaranteed ULT drop off too (one e2e check turns it on) // finale off too: several suites kill bosses repeatedly
      await page.waitForTimeout(200);
    },
    finish: async () => {
      api.check('no page errors', errors.length === 0, errors.join(' | '));
      console.log(results.join('\n'));
      await browser.close();
      process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
    },
  };
  return api;
}
