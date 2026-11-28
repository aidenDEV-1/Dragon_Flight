// Enemy unlocks (normal → charger → defender), charger ram/shoot-down, defender shield.
import { open, OUT, setTime } from './lib.mjs';
const t = await open();
await t.start();
const kindsAt = async (startMs, watchMs) => {
  // jump without crossing the 75s boss mark (a boss fight would restrict spawns to normal/charger)
  await setTime(t, startMs);
  await t.game((s) => { s.run.health.invincibleUntilMs = 1e12; return 1; });
  const seen = new Set();
  for (let i = 0; i < watchMs / 250; i++) {
    await t.sleep(250);
    (await t.game((s) => s.enemies.getChildren().filter((e) => e.active).map((e) => e.getData('state').kind))).forEach((k) => seen.add(k));
  }
  return [...seen].sort();
};
const early = await kindsAt(5000, 4000);
t.check('0-30s only normal', early.length && early.every((k) => k === 'normal'), early);
const mid = await kindsAt(40000, 12000);
t.check('40s has charger', mid.includes('charger') && !mid.includes('defender'), mid);
const late = await kindsAt(100000, 12000);
t.check('100s has defender', late.includes('defender'), late);
await t.page.screenshot({ path: `${OUT}/enemies-mix.png` });
// defender shield
const def = await t.page.evaluate(async () => {
  const s = window.__SKY_GAME__.scene.getScene('Game');
  const mod = await import('/src/entities/enemies.ts');
  s.run.health.invincibleUntilMs = 1e12;
  const e = mod.spawnShip(s.world, 'defender', { x: 240, y: 200 });
  e.setVelocity(0, 0);
  const st = e.getData('state');
  const hp0 = st.hp, hits0 = st.shield.hitsLeft;
  for (let i = 0; i < hits0; i++) mod.onEnemyBulletHit(s.world, e);
  const afterShield = { hp: st.hp, up: st.shield.up, tex: e.texture.key };
  mod.onEnemyBulletHit(s.world, e);
  return { hp0, hits0, afterShield, afterExposed: st.hp };
});
t.check('defender shield halves then breaks', def.afterShield.hp === def.hp0 - def.hits0 * 0.5 && !def.afterShield.up && def.afterShield.tex === 'enemy-defender-broken' && Math.abs(def.afterShield.hp - 1.25 - def.afterExposed) < 1e-9, def);
// charger ram / shoot-down in isolation (no spawns, no stray bullets)
await t.game((s) => { s.run.elapsedMs = 40000; return 1; });
await t.sleep(300);
const r = await t.page.evaluate(async () => {
  const s = window.__SKY_GAME__.scene.getScene('Game');
  const mod = await import('/src/entities/enemies.ts');
  s.enemies.getChildren().forEach((e) => e.active && e.disableBody(true, true));
  s.enemyBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true));
  s.playerBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true));
  s.run.nextFireAtMs = 1e12;          // stop auto fire
  s.run.spawnAccumulatorMs = -1e12;   // stop spawns
  s.run.health = { ...s.run.health, hp: 3, invincibleUntilMs: 0, shield: false };
  s.player.setPosition(240, 600);
  const k0 = s.run.kills;
  mod.spawnShip(s.world, 'charger', { x: 60, y: 200 });
  return { k0 };
});
await t.sleep(2500);
const after = await t.game((s) => ({ hp: s.run.health.hp, kills: s.run.kills }));
t.check('charger homes in and rams: hp-1, no kill credit', after.hp === 2 && after.kills === r.k0, { ...after, k0: r.k0 });
// shot down → kill +1
const r2 = await t.page.evaluate(async () => {
  const s = window.__SKY_GAME__.scene.getScene('Game');
  const mod = await import('/src/entities/enemies.ts');
  s.run.health.invincibleUntilMs = 1e12;
  const k0 = s.run.kills;
  const e = mod.spawnShip(s.world, 'charger', { x: 240, y: 100 });
  s.run.nextFireAtMs = 0; // resume fire
  return { k0, hp: e.getData('state').hp };
});
await t.sleep(1500); // bullets need ~0.5s to reach the charger
const after2 = await t.game((s) => s.run.kills);
t.check('charger shot down: kill +1', after2 === r2.k0 + 1, { after2, ...r2 });
const fps = await t.page.evaluate(() => Math.round(window.__SKY_GAME__.loop.actualFps));
t.check('fps', fps >= 55, fps);
await t.finish();
