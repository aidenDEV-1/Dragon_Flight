// Crescent look (Lv9-21 texture keys + glow-padded texture with a 16x12 hitbox (32x24 texture px)); T02 muzzle flash, T03 hit sparks append below.
import { open, OUT, setTime } from './lib.mjs';
const t = await open();
await t.start();
const isolate = () => t.game((s) => {
  s.enemies.getChildren().forEach((e) => e.active && e.disableBody(true, true));
  s.enemyBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true));
  s.playerBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true));
  s.run.spawnAccumulatorMs = -1e12;
  s.run.health = { ...s.run.health, invincibleUntilMs: 1e12 };
  s.player.setPosition(240, 700);
  return 1;
});
const fireAt = (lv) => t.game((s, lv) => { s.playerBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true)); s.run.powerLevel = lv; s.run.nextFireAtMs = 0; return 1; }, lv);
await isolate();
for (const [lv, key, tw, th, hbw] of [[9, 'bullet-crescent', 40, 88, 32], [10, 'bullet-crescent', 40, 88, 32], [12, 'bullet-crescent-amber', 40, 92, 32], [14, 'bullet-crescent-ember', 40, 100, 32], [15, 'bullet-crescent-blaze', 40, 104, 32], [16, 'bullet-crescent-inferno', 40, 108, 32], [17, 'bullet-dragon-17', 50, 108, 40], [21, 'bullet-dragon-21', 44, 110, 36]]) {
  await fireAt(lv);
  await t.sleep(40);
  const st = await t.game((s) => {
    const b = s.playerBullets.getChildren().find((x) => x.active);
    return { key: b.texture.key, w: b.width, h: b.height, bw: b.body.width, bh: b.body.height, ox: b.body.offset.x, oy: b.body.offset.y };
  });
  t.check(`Lv${lv} breath texture + ${(hbw * 0.7).toFixed(1)}x16.8 hitbox`, st.key === key && st.w === tw && st.h === th && Math.abs(st.bw - hbw * 0.7) < 0.01 && Math.abs(st.bh - 16.8) < 0.01 && st.ox === (tw - hbw) / 2 && st.oy === 4, st);
  if (lv === 9 || lv === 16) { await t.sleep(200); await t.page.screenshot({ path: `${OUT}/effects-crescent-lv${lv}.png` }); }
}
// a bolt fired after a crescent must not keep the crescent's offset (pooled sprite)
await fireAt(5);
await t.sleep(40);
const bolt = await t.game((s) => { const b = s.playerBullets.getChildren().find((x) => x.active); return { bw: b.body.width, bh: b.body.height, ox: b.body.offset.x, oy: b.body.offset.y }; });
t.check('bolt hitbox reset after crescents', Math.abs(bolt.bw - 5.6) < 0.01 && Math.abs(bolt.bh - 19.6) < 0.01 && bolt.ox === 4 && bolt.oy === 4, bolt);
// muzzle flash: none for bolts, Lv9 one-line width, Lv13 five-line width, fades within 75ms
const flashAfterFire = async (lv) => {
  await t.game((s, lv) => { s.run.powerLevel = lv; s.muzzleFlashAtMs = -Infinity; s.run.nextFireAtMs = 0; return 1; }, lv);
  await t.sleep(20);
  return t.game((s) => ({ visible: s.muzzleFlash.visible, w: Math.round(s.muzzleFlash.displayWidth), alpha: s.muzzleFlash.alpha, tint: s.muzzleFlash.tintTopLeft, dy: Math.round(s.muzzleFlash.y - s.player.y) }));
};
const f5 = await flashAfterFire(5);
t.check('no muzzle flash for bolts (Lv5)', !f5.visible, f5);
const f9 = await flashAfterFire(9);
t.check('Lv9 muzzle flash: light violet, 3 lines 20px apart (x1.4: 87px), in front of the ship', f9.visible && f9.w === 87 && f9.alpha > 0 && f9.tint === 0xe9d5ff && f9.dy === -28, f9);
const f13 = await flashAfterFire(13);
await t.page.screenshot({ path: `${OUT}/effects-muzzle-lv13.png` });
t.check('Lv13 muzzle flash spans 5 lines 20px apart (x1.4: 143px)', f13.visible && f13.w === 143, f13);
await t.game((s) => { s.run.nextFireAtMs = 1e12; return 1; });
await t.sleep(150);
const gone = await t.game((s) => s.muzzleFlash.visible);
t.check('muzzle flash fades when firing stops', gone === false, gone);
// hit sparks: record hitSpark calls, check color and that particles are alive right after the hit
const watchSparks = () => t.game((s) => {
  const proto = Object.getPrototypeOf(s);
  s.__sparks = [];
  s.hitSpark = (x, y, c) => { s.__sparks.push(c); return proto.hitSpark.call(s, x, y, c); };
  return 1;
});
const sparkState = (color) => t.game((s, color) => ({ n: s.__sparks.length, ok: s.__sparks.every((c) => c === color), alive: s.sparkEmitters.get(color).getAliveParticleCount() }), color);
const sparkOnHit = async (lv, color) => {
  await isolate();
  await watchSparks();
  await t.page.evaluate(async (lv) => {
    const s = window.__SKY_GAME__.scene.getScene('Game');
    const mod = await import('/src/entities/enemies.ts');
    mod.spawnShip(s.world, 'normal', { x: 240, y: 450 });
    s.run.powerLevel = lv; s.run.nextFireAtMs = 0;
  }, lv);
  for (let i = 0; i < 25; i++) {
    const st = await sparkState(color);
    if (st.n >= 1 && st.alive > 0) return st;
    await t.sleep(40);
  }
  return sparkState(color);
};
const sBolt = await sparkOnHit(1, 0x80d8ff);
t.check('bolt hit makes blue sparks', sBolt.n >= 1 && sBolt.ok && sBolt.alive > 0 && sBolt.alive <= 90, sBolt);
const sCres = await sparkOnHit(9, 0xe9d5ff);
await t.page.screenshot({ path: `${OUT}/effects-spark-lv9.png` });
t.check('breath hit makes violet sparks', sCres.n >= 1 && sCres.ok && sCres.alive > 0, sCres);
await t.game((s) => { s.run.nextFireAtMs = 1e12; return 1; });
await t.sleep(300);
const faded = await t.game((s) => [...s.sparkEmitters.values()].reduce((a, e) => a + e.getAliveParticleCount(), 0));
t.check('sparks fade within 0.3s', faded === 0, faded);
// boss intro: short freeze with a WARNING banner, then the fight resumes
await isolate();
await t.game((s) => { s.bossIntroMs = 900; s.run.nextFireAtMs = 1e12; return 1; });
await setTime(t, 54900, 54800);
await t.sleep(150);
const i0 = await t.game((s) => ({ left: s.bossIntroLeftMs, paused: s.physics.world.isPaused, shown: s.bossIntroLayer.visible, name: s.bossIntroName.text, ms: s.run.elapsedMs, boss: !!s.boss }));
await t.page.screenshot({ path: `${OUT}/effects-boss-intro.png` });
await t.sleep(200);
const i1 = await t.game((s) => s.run.elapsedMs);
t.check('boss intro freezes time with a WARNING banner', i0.boss && i0.left > 0 && i0.paused && i0.shown && i0.name.startsWith('BOSS · ') && i1 === i0.ms, { ...i0, i1 });
await t.sleep(900);
const i2 = await t.game((s) => ({ left: s.bossIntroLeftMs, paused: s.physics.world.isPaused, shown: s.bossIntroLayer.visible, ms: s.run.elapsedMs }));
await t.sleep(200);
const i3 = await t.game((s) => s.run.elapsedMs);
t.check('boss intro ends and the game resumes', i2.left === 0 && !i2.paused && !i2.shown && i3 > i2.ms, { ...i2, i3 });
// dragon: 4-frame wing animation, 56px tall, trapezoid hitbox (bullets on the wing miss, on the chest hit)
const dragon = await t.game((s) => ({ key: s.player.texture.key, h: s.player.height, anim: s.player.anims.currentAnim?.key, bw: s.player.body.width, bh: s.player.body.height }));
// a single sample 300ms later can land on the same frame again (the cycle repeats), so watch for any other frame for up to 1s
const frame2 = await t.page.waitForFunction((k) => { const key = window.__SKY_GAME__.scene.getScene('Game').player.texture.key; return key !== k && key; }, dragon.key, { timeout: 1000, polling: 20 })
  .then((h) => h.jsonValue()).catch(() => dragon.key);
await t.game((s) => {
  s.enemyBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true));
  s.run.health = { ...s.run.health, hp: 3, invincibleUntilMs: 0, shield: false };
  s.player.setPosition(240, 600);
  s.fireEnemyBullet({ x: 240 - 17, y: 600 - 5, angleRad: Math.PI / 2, speed: 0, size: 'small' }); // wing
  return 1;
});
await t.sleep(150);
const wing = await t.game((s) => s.run.health.hp);
await t.game((s) => { s.enemyBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true)); s.fireEnemyBullet({ x: 240, y: 598, angleRad: Math.PI / 2, speed: 0, size: 'small' }); return 1; });
await t.sleep(150);
const chest = await t.game((s) => s.run.health.hp);
await t.page.screenshot({ path: `${OUT}/dragon-player.png` });
t.check('dragon: animated 112px HD sprite (x0.7), 19.6x36.4 body; wing graze misses, chest hit counts', dragon.anim === 'dragon-fly' && dragon.h === 112 && Math.abs(dragon.bw - 19.6) < 0.01 && Math.abs(dragon.bh - 36.4) < 0.01 && frame2 !== dragon.key && wing === 3 && chest === 2, { dragon, frame2, wing, chest });
await t.finish();
