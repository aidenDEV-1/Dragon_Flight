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
// defender: the shield blocks 6 volleys (ring fades), then the body dies on its 2nd hit; one volley counts once
const def = await t.page.evaluate(async () => {
  const s = window.__SKY_GAME__.scene.getScene('Game');
  const mod = await import('/src/entities/enemies.ts');
  s.run.health.invincibleUntilMs = 1e12;
  const e = mod.spawnShip(s.world, 'defender', { x: 240, y: 200 });
  e.setVelocity(0, 0);
  const st = e.getData('state');
  const texes = [e.texture.key];
  const same = [mod.onEnemyBulletHit(s.world, e, 99, 1), mod.onEnemyBulletHit(s.world, e, 99, 1)]; // same volley twice
  const afterSame = st.shield.hitsLeft;
  for (let v = 2; v <= 6; v++) { mod.onEnemyBulletHit(s.world, e, 99, v); texes.push(e.texture.key); }
  const broken = { up: st.shield.up, tex: e.texture.key };
  const body1 = mod.onEnemyBulletHit(s.world, e, 1, 7);
  const body2 = mod.onEnemyBulletHit(s.world, e, 1, 8);
  e.disableBody(true, true);
  return { texes, same, afterSame, broken, body1, body2 };
});
t.check('defender: 6 volleys on the shield (ring fades), then dies on the 2nd body hit', def.afterSame === 5 && def.same.every((x) => x === false)
  && def.texes.join() === 'enemy-defender,enemy-defender-s4,enemy-defender-s3,enemy-defender-s2,enemy-defender-s1,enemy-defender-broken'
  && !def.broken.up && def.body1 === false && def.body2 === true, def);
// real weapon: Lv13 five piercing crescents per volley still need 6 + 2 volleys
await t.page.evaluate(async () => {
  const s = window.__SKY_GAME__.scene.getScene('Game');
  s.enemies.getChildren().forEach((x) => x.active && x.disableBody(true, true));
  s.run.spawnAccumulatorMs = -1e12;
  const mod = await import('/src/entities/enemies.ts');
  const e = mod.spawnShip(s.world, 'defender', { x: 240, y: 300 });
  e.setVelocity(0, 0);
  s.player.setPosition(240, 700);
  s.run.powerLevel = 13; s.run.nextFireAtMs = 0;
  window.__def = e;
  return 1;
});
await t.sleep(700);
const midDef = await t.game(() => ({ alive: window.__def.active, left: window.__def.getData('state').shield.hitsLeft }));
await t.sleep(1500);
const endDef = await t.game(() => ({ alive: window.__def.active }));
t.check('Lv13 needs several volleys (alive at 0.7s, dead by 2.2s)', midDef.alive && midDef.left > 0 && endDef.alive === false, { midDef, endDef });
await t.game((s) => { s.run.nextFireAtMs = 1e12; s.run.spawnAccumulatorMs = 0; return 1; });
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
