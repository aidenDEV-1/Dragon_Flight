// Mine zones: 1s warning, inside/outside damage, pause freeze, ultimate keeps warnings, natural spawns.
import { open, OUT } from './lib.mjs';
const t = await open();
await t.start();
const iso = () => t.page.evaluate(() => {
  const s = window.__SKY_GAME__.scene.getScene('Game');
  s.enemies.getChildren().forEach((e) => e.active && e.disableBody(true, true));
  s.enemyBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true));
  s.run.spawnAccumulatorMs = -1e12;
  s.run.health = { ...s.run.health, hp: 3, invincibleUntilMs: 0, shield: false };
  s.player.setPosition(240, 600);
});
const addMine = (x, y) => t.game((s, a) => { s.hazards.addMine(a.x, a.y, 50, s.run.elapsedMs + 1000); return 1; }, { x, y });
await iso();
await addMine(240, 600);     // under the player
await addMine(100, 300);     // far away
await t.sleep(500);
await t.page.screenshot({ path: `${OUT}/mines-warning.png` });
const mid = await t.game((s) => ({ mines: s.hazards.mines.length, hp: s.run.health.hp }));
await t.sleep(700);
const after = await t.game((s) => ({ mines: s.hazards.mines.length, hp: s.run.health.hp }));
t.check('warning 1s then explode: inside → hp-1 once', mid.mines === 2 && mid.hp === 3 && after.mines === 0 && after.hp === 2, { mid, after });
// outside → no damage
await iso();
await addMine(240, 600);
await t.game((s) => { s.player.setPosition(240, 400); return 1; });
await t.sleep(1200);
t.check('outside the zone → no damage', (await t.game((s) => s.run.health.hp)) === 3);
// pause freezes the countdown
await iso();
await addMine(240, 600);
await t.page.keyboard.press('Escape');
await t.sleep(1500);
const paused = await t.game((s) => s.hazards.mines.length);
await t.page.keyboard.press('Escape');
await t.sleep(1200);
t.check('pause freezes mines', paused === 1 && (await t.game((s) => s.run.health.hp)) === 2, paused);
// ultimate keeps the warnings
await iso();
await addMine(100, 300);
await t.game((s) => { s.run.ultGauge = 100; return 1; });
await t.page.keyboard.press('Space');
await t.sleep(50);
t.check('ultimate keeps mine warnings', (await t.game((s) => s.hazards.mines.length)) === 1);
// natural spawning: all ship kinds and mine zones within 25s at 125s
await t.game((s) => { s.run.elapsedMs = 125000; s.prevElapsedMs = 125000; s.run.spawnAccumulatorMs = 0; s.run.health.invincibleUntilMs = 1e12; return 1; }); // re-enable spawns turned off above
let seen = 0, shot = false;
const kinds = new Set();
for (let i = 0; i < 100; i++) {
  await t.sleep(250);
  const r = await t.game((s) => ({ m: s.hazards.mines.length, k: s.enemies.getChildren().filter((e) => e.active).map((e) => e.getData('state').kind) }));
  r.k.forEach((k) => kinds.add(k));
  if (r.m > 0 && !shot) { await t.page.screenshot({ path: `${OUT}/mines-natural.png` }); shot = true; }
  seen = Math.max(seen, r.m);
}
t.check('mines spawn naturally after 120s', seen > 0, seen);
t.check('all ship kinds appear', ['normal', 'charger', 'sniper', 'defender'].every((k) => kinds.has(k)), [...kinds]);
await t.finish();
