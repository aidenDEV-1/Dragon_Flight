// Final (3rd) boss kill → 5s gold festival (fast coins, no magnet, no damage) → CLEAR screen, run recorded.
import { open, OUT, setTime } from './lib.mjs';
const t = await open();
await t.page.evaluate(() => localStorage.removeItem('skyadventure.localBest'));
await t.start();
await t.game((s) => { s.finaleOn = true; s.run.bossesDefeated = 2; s.run.health.invincibleUntilMs = 1e12; s.run.nextFireAtMs = 1e12; s.player.setPosition(360, 700); return 1; });
await setTime(t, 54900, 54800); // the boss comes at the cycle-0 mark (55s); bossesDefeated = 2 makes it the 3rd
await t.sleep(3500); // entering
await t.page.evaluate(async () => {
  const s = window.__SKY_GAME__.scene.getScene('Game');
  const mod = await import('/src/entities/enemies.ts');
  mod.spawnShip(s.world, 'normal', { x: 100, y: 200 });
  s.boss.health = { ...s.boss.health, hp: 1, invulnUntilMs: 0 };
  s.onBossDamaged(s.boss.hit(5, s.run.elapsedMs));
  return 1;
});
await t.sleep(100);
const f0 = await t.game((s) => ({ boss: s.boss, fest: s.festivalStartMs !== null, enemies: s.enemies.countActive(true), bullets: s.enemyBullets.countActive(true), banner: s.hud.bannerText.text }));
t.check('3rd boss kill starts the gold festival and clears the field', f0.boss === null && f0.fest && f0.enemies === 0 && f0.bullets === 0 && f0.banner === 'GOLD FESTIVAL!', f0);
// touch only: a coin straight above is taken, one 48px to the side passes by (inside the old 60px magnet)
await t.game((s) => {
  // pause the rain while probing: a collected probe coin goes back to the pool and would come back as a rain coin
  s.__spawned = s.festivalSpawned; s.festivalSpawned = 1e9;
  const mk = (dx) => { const c = s.dropFestivalCoin(); c.setPosition(s.player.x + dx, s.player.y - 100); return c; };
  s.__touch = mk(0); s.__side = mk(48);
  return 1;
});
await t.sleep(350);
const probe = await t.game((s) => ({ touch: s.__touch.active, side: s.__side.active, dx: Math.round(s.__side.x - s.player.x), magnet: s.__side.getData('magnet') }));
await t.game((s) => { s.festivalSpawned = s.__spawned; return 1; }); // resume (the missed coins fall at once)
t.check('festival coins need real contact (no magnet)', !probe.touch && probe.side && probe.dx === 48 && probe.magnet === false, probe);
await t.sleep(800);
const f1 = await t.game((s) => {
  const fc = s.coins.getChildren().filter((c) => c.active && c.getData('noMagnet') === true);
  return { n: fc.length, fast: fc.every((c) => Math.round(c.body.velocity.y) === 520 && c.body.velocity.x === 0), enemies: s.enemies.countActive(true), boss: s.boss };
});
await t.page.screenshot({ path: `${OUT}/finale-festival.png` });
t.check('coins rain fast from the top; no enemies, no boss', f1.n >= 15 && f1.fast && f1.enemies === 0 && f1.boss === null, f1);
const safe = await t.game((s) => { s.run.health = { ...s.run.health, invincibleUntilMs: 0, shield: false }; const hp = s.run.health.hp; s.damagePlayer(); return { before: hp, after: s.run.health.hp }; });
t.check('no damage during the festival', safe.after === safe.before, safe);
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('GameOver'), null, { timeout: 10000 });
await t.sleep(200);
const end = await t.page.evaluate(() => {
  const g = window.__SKY_GAME__.scene.getScene('Game');
  const texts = window.__SKY_GAME__.scene.getScene('GameOver').children.list.filter((o) => o.type === 'Text').map((o) => o.text);
  return { festMs: Math.round(g.run.elapsedMs - g.festivalStartMs), texts, best: localStorage.getItem('skyadventure.localBest') !== null };
});
await t.page.screenshot({ path: `${OUT}/finale-clear.png` });
t.check('CLEAR screen after the festival (≥6.5s), run recorded', end.festMs >= 6500 && end.texts.includes('CLEAR!') && end.texts.some((x) => x.startsWith('코인 +')) && end.best, end);
await t.finish();
