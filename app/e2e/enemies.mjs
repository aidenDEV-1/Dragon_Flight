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
// after the 2nd boss: shield blocks 6 volleys, slow 5-way volleys while shielded, dies when the shield breaks
const tough = await t.page.evaluate(async () => {
  const s = window.__SKY_GAME__.scene.getScene('Game');
  s.enemies.getChildren().forEach((x) => x.active && x.disableBody(true, true));
  s.enemyBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true));
  s.playerBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true));
  s.run.nextFireAtMs = 1e12; s.run.spawnAccumulatorMs = -1e12; // only the scripted hits below
  s.run.health.invincibleUntilMs = 1e12;
  const mod = await import('/src/entities/enemies.ts');
  const def0 = s.run.bossesDefeated;
  s.run.bossesDefeated = 2; // spawned after the 2nd boss
  const e = mod.spawnShip(s.world, 'defender', { x: 240, y: 200 });
  s.run.bossesDefeated = def0;
  e.setVelocity(0, 0);
  const st = e.getData('state');
  st.nextFireAtMs = s.run.elapsedMs; // fire now, still shielded
  window.__tough = e;
  return { hits: st.shield.hitsLeft, tough: st.shield.tough };
});
await t.sleep(150);
const toughShot = await t.game((s) => {
  const big = s.enemyBullets.getChildren().filter((b) => b.active && b.texture.key === 'bullet-enemy-large');
  return { big: big.length, maxSpeed: Math.max(...big.map((b) => Math.hypot(b.body.velocity.x, b.body.velocity.y))), bulletSpeed: s.diff.enemyBulletSpeed, up: window.__tough.getData('state').shield.up };
});
const toughHits = await t.page.evaluate(async () => {
  const s = window.__SKY_GAME__.scene.getScene('Game');
  const mod = await import('/src/entities/enemies.ts');
  const e = window.__tough;
  const r = [];
  for (let v = 1; v <= 6; v++) r.push(mod.onEnemyBulletHit(s.world, e, 99, 2000 + v));
  e.disableBody(true, true);
  return r;
});
t.check('after the 2nd boss, defender: slow 5-way while shielded, 6 blocks, dies when the shield breaks',
  tough.tough && tough.hits === 6 && toughShot.big === 5 && toughShot.up && toughShot.maxSpeed < toughShot.bulletSpeed * 0.7
  && toughHits.join() === 'false,false,false,false,false,true', { tough, toughShot, toughHits });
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
// attack: silent while shielded; once the shield breaks → 1.1s charge (orb grows) → five red big shots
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
t.check('shielded defender holds fire (no orb, no shots for 2.1s)', calm.charging.bullets === 0 && !calm.charging.orb && calm.n === 0, calm);
const rage = await atk(true);
await t.page.screenshot({ path: `${OUT}/enemies-defender-shot.png` });
t.check('enraged defender (shield broken) charges 1.1s, then fires 5 red big shots (28px HD)', rage.charging.bullets === 0 && rage.charging.orb && rage.n === 5 && rage.w === 28, rage);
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
// after the 2nd boss: an orange warning line, then a slow fireball straight down that player shots pass through
const met0 = await t.game((s) => {
  s.enemies.getChildren().forEach((x) => x.active && x.disableBody(true, true));
  s.enemyBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true));
  s.hazards.telegraphs.length = 0;
  s.run.spawnAccumulatorMs = -1e12; s.run.health.invincibleUntilMs = 1e12; s.run.nextFireAtMs = 1e12;
  s.meteorOn = true; s.run.bossesDefeated = 2; s.nextMeteorAtMs = s.run.elapsedMs;
  return 1;
});
await t.sleep(120);
const met1 = await t.game((s) => {
  const tel = s.hazards.telegraphs.filter((x) => x.color === 0xff9100);
  return { tel: tel.length, vertical: tel.every((x) => x.seg.x1 === x.seg.x2 && x.seg.y1 === 0), x: tel[0]?.seg.x1, meteors: s.enemyBullets.getChildren().filter((b) => b.active && b.texture.key === 'bullet-meteor').length };
});
await t.sleep(1000);
const met2 = await t.game((s) => {
  const m = s.enemyBullets.getChildren().filter((b) => b.active && b.texture.key === 'bullet-meteor');
  const r = m.map((b) => ({ x: Math.round(b.x), vx: Math.round(b.body.velocity.x), vy: Math.round(b.body.velocity.y) }));
  s.meteorOn = false; s.run.bossesDefeated = 0;
  m.forEach((b) => b.disableBody(true, true));
  return r;
});
t.check('after the 2nd boss: warning line first, then a slow fireball straight down',
  met0 === 1 && met1.tel === 1 && met1.vertical && met1.meteors === 0 && met2.length === 1 && Math.abs(met2[0].x - met1.x) <= 1 && met2[0].vx === 0 && met2[0].vy === 200, { met1, met2 });
// every non-boss enemy is a UFO with a circle body
const ufo = await t.page.evaluate(async () => {
  const s = window.__SKY_GAME__.scene.getScene('Game');
  const mod = await import('/src/entities/enemies.ts');
  const out = {};
  for (const kind of ['normal', 'charger', 'defender', 'sniper']) {
    const e = mod.spawnShip(s.world, kind, { x: 300, y: 300 });
    out[kind] = { key: e.texture.key, w: e.width, circle: e.body.isCircle, r: Math.round((e.body.width / 2) * 10) / 10, rot: e.rotation }; // body.halfWidth is floored by Phaser
    e.disableBody(true, true);
  }
  return out;
});
t.check('non-boss enemies: UFO textures with circle bodies',
  ufo.normal.w === 72 && ufo.defender.w === 84 && Object.values(ufo).every((u) => u.circle)
  && Math.abs(ufo.normal.r - 28.8 * 0.65) < 0.2 && Math.abs(ufo.defender.r - 38.64 * 0.65) < 0.2, ufo);
const art = await t.game((s) => {
  const tm = s.textures;
  const p = (key, x, y) => tm.getPixel(x, y, key) ?? { r: 0, g: 0, b: 0, a: 0 };
  const pick = (c) => ({ r: c.r, g: c.g, b: c.b, a: c.alpha ?? c.a });
  const names = ['normal', 'charger', 'sniper', 'drone', 'defender', 'defender-broken'];
  return {
    face: pick(p('enemy', 36, 32)),
    bubble: pick(p('enemy-defender', 4, 42)),
    bubbleS1: pick(p('enemy-defender-s1', 4, 42)),
    broken: pick(p('enemy-defender-broken', 4, 42)),
    alienShield: pick(p('enemy-defender', 43, 40)),
    alienBroken: pick(p('enemy-defender-broken', 43, 40)),
    srcLoaded: names.every((n) => tm.exists(`ufo-sprite-${n}`) && tm.get(`ufo-sprite-${n}`).getSourceImage().width > 0),
  };
});
const green = (c) => c.g > c.r && c.g > c.b && c.a > 200;
t.check('reference-art UFOs: alien in the window, defender bubble fades by stage and is gone when broken',
  art.srcLoaded && green(art.face) && art.bubble.a > 200 && art.bubbleS1.a > 0 && art.bubbleS1.a < art.bubble.a
  && art.broken.a === 0 && green(art.alienShield) && green(art.alienBroken), art);
// photo faces: bake a solid test "photo" into every UFO, spawned enemies pick it and defenders keep it
const faces = await t.page.evaluate(async () => {
  const s = window.__SKY_GAME__.scene.getScene('Game');
  const boot = await import('/src/scenes/BootScene.ts');
  const mod = await import('/src/entities/enemies.ts');
  const cv = s.textures.createCanvas('face-test', 40, 60); // non-square: cover crop
  cv.context.fillStyle = '#00ff00'; cv.context.fillRect(0, 0, 40, 60); cv.refresh();
  const c0 = s.registry.get('faceCount');
  boot.bakeFaces(s, ['face-test']);
  const base = s.textures.get('enemy').getSourceImage();
  const baked = s.textures.get('enemy@1').getSourceImage();
  const mid = s.textures.getPixel(36, 30, 'enemy@1'); // face window center (50, 42) x 0.72
  const corner = s.textures.getPixel(1, 1, 'enemy@1');
  const e = mod.spawnShip(s.world, 'defender', { x: 300, y: 300 });
  const k0 = e.texture.key;
  mod.onEnemyBulletHit(s.world, e, 1, 9001);
  const k1 = e.texture.key;
  e.disableBody(true, true);
  s.registry.set('faceCount', c0 ?? 0);
  return { c0: c0 ?? 0, same: base.width === baked.width && base.height === baked.height, mid: mid && [mid.r, mid.g, mid.b], cornerA: corner ? corner.alpha : 0, k0, k1 };
});
t.check('photo faces are baked into the face window and kept by defenders',
  faces.c0 === 0 && faces.same && faces.mid && faces.mid[1] > 200 && faces.mid[0] < 60 && faces.cornerA === 0
  && faces.k0 === 'enemy-defender@1' && faces.k1 === 'enemy-defender-s2@1', faces);
const fps = await t.page.evaluate(() => Math.round(window.__SKY_GAME__.loop.actualFps));
t.check('fps', fps >= 55, fps);
await t.finish();
