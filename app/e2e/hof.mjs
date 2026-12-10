// Hall of fame records (this browser): counters during a run, saved on game over; shop purchases.
import { open } from './lib.mjs';
const t = await open();
await t.page.evaluate(() => localStorage.removeItem('skyadventure.hof'));
await t.start();
// count: 1 dash, 1 ult, 1 heal pickup, 1 hit
const c = await t.game((s) => {
  s.run.ultCharges = 1;
  s.useUltimate();
  s.run.health = { ...s.run.health, invincibleUntilMs: 0 };
  s.damagePlayer();
  return { ...s.run.counters };
});
t.check('counters: ult and hit counted', c.ults === 1 && c.hits === 1, c);
await t.game((s) => { s.run.health = { ...s.run.health, hp: 1, invincibleUntilMs: 0, shield: false }; s.damagePlayer(); return 1; });
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('GameOver'));
await t.sleep(200);
const hof = await t.page.evaluate(() => JSON.parse(localStorage.getItem('skyadventure.hof')));
t.check('game over saves rank 1 and the best counters', hof.ranks.length === 1 && hof.best.ults === 1 && hof.best.hits === 2, hof);
await t.finish();
