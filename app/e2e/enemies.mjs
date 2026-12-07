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
// defender: the shield blocks 3 volleys (ring fades), then the body dies on its 1st hit; one volley counts once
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
  for (let v = 2; v <= 3; v++) { mod.onEnemyBulletHit(s.world, e, 99, v); texes.push(e.texture.key); }
  const broken = { up: st.shield.up, tex: e.texture.key };
  const body1 = mod.onEnemyBulletHit(s.world, e, 1, 4);
  e.disableBody(true, true);
  return { texes, same, afterSame, broken, body1 };
});
t.check('defender: 3 volleys on the shield (ring fades), then dies on the 1st body hit', def.afterSame === 2 && def.same.every((x) => x === false)
  && def.texes.join() === 'enemy-defender,enemy-defender-s1,enemy-defender-broken'
  && !def.broken.up && def.body1 === true, def);
// pressure >= 4.0: the body takes 2 hits and the 5-way volley fires the moment the shield breaks
const tough = await t.page.evaluate(async () => {
  const s = window.__SKY_GAME__.scene.getScene('Game');
  s.enemies.getChildren().forEach((x) => x.active && x.disableBody(true, true));
  s.enemyBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true));
  s.playerBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true));
  s.run.nextFireAtMs = 1e12; s.run.spawnAccumulatorMs = -1e12; // only the scripted hits below
  s.run.health.invincibleUntilMs = 1e12;
  const mod = await import('/src/entities/enemies.ts');
  const orig = s.world.difficulty;
  s.world.difficulty = () => ({ ...orig(), pressure: 4.2 });
  const e = mod.spawnShip(s.world, 'defender', { x: 240, y: 200 });
  s.world.difficulty = orig;
  e.setVelocity(0, 0);
  const st = e.getData('state');
  st.nextFireAtMs = s.run.elapsedMs + 60000; // not charging yet
  const bodyHits = st.shield.bodyHitsLeft;
  for (let v = 1; v <= 3; v++) mod.onEnemyBulletHit(s.world, e, 99, 1000 + v);
  window.__tough = e;
  return { bodyHits, fireIn: Math.round(st.nextFireAtMs - s.run.elapsedMs) };
});
await t.sleep(150);
const toughShot = await t.game((s) => ({ big: s.enemyBullets.getChildren().filter((b) => b.active && b.texture.key === 'bullet-enemy-large').length, alive: window.__tough.active }));
const toughHits = await t.page.evaluate(async () => {
  const s = window.__SKY_GAME__.scene.getScene('Game');
  const mod = await import('/src/entities/enemies.ts');
  const e = window.__tough;
  const b1 = mod.onEnemyBulletHit(s.world, e, 1, 1004);
  const b2 = mod.onEnemyBulletHit(s.world, e, 1, 1005);
  e.disableBody(true, true);
  return { b1, b2 };
});
t.check('pressure >= 4.0 defender: 5-way right when the shield breaks, body takes 2 hits', tough.bodyHits === 2 && tough.fireIn <= 0 && toughShot.big === 5 && toughShot.alive && toughHits.b1 === false && toughHits.b2 === true, { tough, toughShot, toughHits });
// real weapon: Lv13 five piercing crescents per volley still need 3 + 1 volleys
await t.page.evaluate(async () => {
  const s = window.__SKY_GAME__.scene.getScene('Game');
  s.enemies.getChildren().forEach((x) => x.active && x.disableBody(true, true));
  s.playerBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true));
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
// attack: 1.8s charge (orb grows) → three red 14px shots; enraged after the shield breaks → five shots
const atk = async (breakShield) => {
  await t.page.evaluate(async (breakShield) => {
    const s = window.__SKY_GAME__.scene.getScene('Game');
    s.enemies.getChildren().forEach((x) => x.active && x.disableBody(true, true));
    s.enemyBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true));
    s.playerBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true)); // in-flight shots would hit it
    s.run.spawnAccumulatorMs = -1e12; s.run.nextFireAtMs = 1e12;
    const mod = await import('/src/entities/enemies.ts');
    const e = mod.spawnShip(s.world, 'defender', { x: 240, y: 200 });
    e.setVelocity(0, 0);
    if (breakShield) for (let v = 0; v < 3; v++) mod.onEnemyBulletHit(s.world, e, 1);
    window.__def = e;
  }, breakShield);
  await t.sleep(breakShield ? 600 : 1000);
  const charging = await t.game((s) => ({ bullets: s.enemyBullets.countActive(true), orb: s.defenderCharge.commandBuffer.length > 0 }));
  await t.sleep(breakShield ? 700 : 1100);
  const shots = await t.game((s) => s.enemyBullets.getChildren().filter((b) => b.active && b.texture.key === 'bullet-enemy-large').map((b) => ({ w: b.width })));
  return { charging, n: shots.length, w: shots[0]?.w };
};
const calm = await atk(false);
await t.page.screenshot({ path: `${OUT}/enemies-defender-shot.png` });
t.check('defender charges 1.8s, then fires 3 red 14px shots', calm.charging.bullets === 0 && calm.charging.orb && calm.n === 3 && calm.w === 14, calm);
const rage = await atk(true);
t.check('enraged defender (no shield) fires 5 shots after 1.1s', rage.charging.bullets === 0 && rage.n === 5, rage);
await t.game((s) => { s.enemies.getChildren().forEach((x) => x.active && x.disableBody(true, true)); s.enemyBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true)); s.run.spawnAccumulatorMs = 0; return 1; });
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
// before boss 2: a charger that has committed keeps its line when the player sidesteps
const r3 = await t.page.evaluate(async () => {
  const s = window.__SKY_GAME__.scene.getScene('Game');
  const mod = await import('/src/entities/enemies.ts');
  s.enemies.getChildren().forEach((e) => e.active && e.disableBody(true, true));
  s.run.nextFireAtMs = 1e12;
  s.run.health = { ...s.run.health, hp: 3, invincibleUntilMs: 1e12, shield: false };
  s.player.setPosition(288, 650);
  window.__ch = mod.spawnShip(s.world, 'charger', { x: 288, y: 300 });
  return { lock: window.__ch.getData('state').chargerLock };
});
await t.sleep(900); // reaches 160px above the player → committed
const c1 = await t.game((s) => { const st = window.__ch.getData('state'); s.player.setPosition(120, 650); return { lock: st.chargerLock, x: window.__ch.x, y: window.__ch.y }; });
await t.sleep(500);
const c2 = await t.game(() => ({ lock: window.__ch.getData('state').chargerLock, x: window.__ch.x }));
t.check('early charger: down-cone homing, keeps its line after a dodge',
  r3.lock === 'homing' && c1.lock === 'committed' && c2.lock === 'committed' && Math.abs(c2.x - c1.x) < 4, { r3, c1, c2 });
// from boss 2 on: regular homing (no lock)
const lateLock = await t.page.evaluate(async () => {
  const s = window.__SKY_GAME__.scene.getScene('Game');
  const mod = await import('/src/entities/enemies.ts');
  s.run.bossesDefeated = 2;
  const e = mod.spawnShip(s.world, 'charger', { x: 288, y: 100 });
  s.run.bossesDefeated = 0;
  const lock = e.getData('state').chargerLock;
  e.disableBody(true, true);
  return lock;
});
t.check('late charger uses the regular homing', lateLock === null, lateLock);
// normal HP by boss stage (no boss on screen here): 1 → 2 → 3 → 4
const hps = await t.page.evaluate(async () => {
  const s = window.__SKY_GAME__.scene.getScene('Game');
  const mod = await import('/src/entities/enemies.ts');
  const saved = { d: s.run.bossesDefeated, k: s.run.lastBossKillAtMs };
  const hpAt = (defeated, sinceKillMs) => {
    s.run.bossesDefeated = defeated;
    s.run.lastBossKillAtMs = s.run.elapsedMs - sinceKillMs;
    const e = mod.spawnShip(s.world, 'normal', { x: 100, y: -30 });
    const hp = e.getData('state').hp;
    e.disableBody(true, true);
    return hp;
  };
  const out = [hpAt(0, Infinity), hpAt(1, 5000), hpAt(2, 5000), hpAt(2, 25000)];
  s.run.bossesDefeated = saved.d; s.run.lastBossKillAtMs = saved.k;
  return out;
});
t.check('normal HP by boss stage 1/2/3/4', hps.join() === '1,2,3,4', hps);
// charger HP never above 2, even at high pressure (diff is replaced every frame, so set and read in one call)
const chHp = await t.page.evaluate(async () => {
  const s = window.__SKY_GAME__.scene.getScene('Game');
  const mod = await import('/src/entities/enemies.ts');
  const saved = s.diff;
  s.diff = { ...saved, baseEnemyHp: 10 };
  const e = mod.spawnShip(s.world, 'charger', { x: 100, y: -30 });
  s.diff = saved;
  const hp = e.getData('state').hp;
  e.disableBody(true, true);
  return hp;
});
t.check('charger HP capped at 2', chHp === 2, chHp);
const fps = await t.page.evaluate(() => Math.round(window.__SKY_GAME__.loop.actualFps));
t.check('fps', fps >= 55, fps);
await t.finish();
