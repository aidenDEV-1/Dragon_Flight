// Gunship boss: 55s spawn, HP bar, first-boss pressure ramp, phases, ultimate damage, boss score (+5000 for the 1st kill), restart.
import { open, OUT } from './lib.mjs';
const t = await open();
await t.start();
await t.game((s) => { s.run.elapsedMs = 54500; s.run.health.invincibleUntilMs = 1e12; s.run.powerLevel = 8; return 1; });
await t.sleep(1000);
const spawned = await t.game((s) => ({ boss: !!s.boss, kind: s.boss?.kind, bar: s.bossBar.g.visible, hpY: s.hud.hpText.y, label: s.bossBar.label.text }));
t.check('boss appears at 55s with bar and HUD offset', spawned.boss && spawned.kind === 'A' && spawned.bar && spawned.hpY >= 40, spawned);
// dragon art when app/src/assets/boss/boss-dragon.png exists (gitignored), otherwise the drawn gunship
const art = await t.game((s) => ({ key: s.boss.sprite.texture.key, w: Math.round(s.boss.sprite.displayWidth), h: Math.round(s.boss.sprite.displayHeight), mouth: s.boss.mouthOffsetY, bodyW: Math.round(s.boss.sprite.body.width) }));
t.check('gunship art: 240px dragon firing from the mouth (or the drawn gunship without the file)',
  (art.key === 'boss-dragon' && art.w === 240 && art.h === 224 && art.mouth === 70 && art.bodyW === 135)
  || (art.key === 'boss-a' && art.w === 156 && art.mouth === 31), art);
// dragon hit shape: a bullet on the wing tip passes, one on the face hits (drawn boss: skipped)
if (art.key === 'boss-dragon') {
  const shape = await t.game((s) => {
    const b = s.boss.sprite;
    const sh = s.boss.hitShape();
    const fake = (x, y) => ({ x, y });
    return { wing: s.bulletHitsBoss(b, fake(b.x - 110, b.y - 60)), face: s.bulletHitsBoss(b, fake(sh.circle.x, sh.circle.y)), claw: s.bulletHitsBoss(b, fake(b.x - 100, b.y + 80)), r: sh.circle.r };
  });
  t.check('dragon hit shape: wing tip and claws pass, the face hits', !shape.wing && !shape.claw && shape.face && shape.r === 40, shape);
}
await t.sleep(2500); // entering done
const grace = await t.game((s) => { s.run.elapsedMs = 100000; return 1; });
await t.sleep(100);
const p1 = await t.game((s) => ({ p: s.diff.pressure, kinds: [...new Set(s.enemies.getChildren().filter((e) => e.active).map((e) => e.getData('state').kind))] }));
t.check('first boss: pressure ramps (2.15 at 100s), simple minions only', Math.abs(p1.p - 2.145) < 0.02 && p1.kinds.every((k) => k === 'normal' || k === 'charger'), p1);
await t.game((s) => { s.run.elapsedMs = 112000; return 1; });
await t.sleep(100);
const p2 = await t.game((s) => s.diff.pressure);
t.check('first boss past 110s: held at 2.4', Math.abs(p2 - 2.4) < 0.02, p2);
await t.page.screenshot({ path: `${OUT}/boss-gunship-p1.png` });
// damage + trail (shots fly straight: stand under the boss)
const hp0 = await t.game((s) => { s.player.setPosition(s.boss.sprite.x, 650); return s.boss.health.hp; });
// follow the patrolling boss (the wider field lets it drift away from a fixed column)
for (let i = 0; i < 10; i++) { await t.game((s) => { s.player.setPosition(s.boss.sprite.x, 650); return 1; }); await t.sleep(150); }
const hp1 = await t.game((s) => ({ hp: s.boss.health.hp, trail: s.bossBar.trail, ratio: s.boss.health.hp / s.boss.health.maxHp, gauge: s.run.ultGauge }));
t.check('bullets damage the boss', hp1.hp < hp0, { hp0, ...hp1 });
// phase 2
await t.game((s) => { s.boss.health = { ...s.boss.health, hp: Math.ceil(s.boss.health.maxHp * 0.6) + 1, phase: 'P1' }; return 1; });
await t.sleep(800);
const ph2 = await t.game((s) => ({ phase: s.boss.health.phase, inv: s.boss.health.invulnUntilMs - s.run.elapsedMs, label: s.bossBar.label.text }));
t.check('phase 2 transition', ph2.phase === 'P2' && ph2.label.endsWith('PHASE 2'), ph2);
// gore: face stage rises with damage, a round burst from the face, face blood builds up (dragon); no fountain images
await t.game((s) => { s.damageBoss(s.boss.health.maxHp * 0.3, s.run.elapsedMs, true); return 1; });
await t.sleep(80); // overlays are set on POST_UPDATE
const gore = await t.game((s) => {
  const L = s.boss.faceLayers;
  return {
    stage: s.boss.faceStage,
    layers: L.length,
    alphas: L.map((o) => Math.round(o.alpha * 100) / 100),
    burst: s.bloodBurst.getAliveParticleCount(),
    fountains: s.children.list.filter((o) => o.texture && String(o.texture.key).startsWith('blood-fountain')).length,
  };
});
t.check(
  'boss gore: stage up, round burst from the face, no fountain images, face blood builds (dragon)',
  gore.stage >= 1 && gore.burst > 0 && gore.fountains === 0 && (gore.layers === 0 || (gore.layers === 4 && gore.alphas[gore.stage - 1] > 0)),
  gore,
);
// hit spray: stand under the boss and fire; streaks from the hit and the face, flying sideways/down
await t.game((s) => { s.player.setPosition(s.boss.sprite.x, 650); s.run.nextFireAtMs = 0; s.nextFaceSprayAtMs = 0; return 1; });
await t.sleep(250);
const spray = await t.game((s) => {
  const face = s.boss.facePoint(358); // FACE.cy
  const alive = s.blood.alive;
  return {
    tex: s.blood.texture.key,
    alive: alive.length,
    nearFace: alive.filter((p) => Math.hypot(p.x - face.x, p.y - face.y) < 120).length,
    up: alive.filter((p) => p.velocityY < -40).length,
  };
});
await t.page.screenshot({ path: `${OUT}/boss-gore.png` });
t.check('hit spray: streaks at the hit and from the face, sideways/down (not a fountain)',
  spray.tex === 'blood-streak' && spray.alive >= 16 && spray.nearFace >= 4 && spray.up <= spray.alive * 0.15, spray);
await t.sleep(6500);
const minions = await t.game((s) => s.enemies.getChildren().filter((e) => e.active).length);
await t.page.screenshot({ path: `${OUT}/boss-gunship-p2.png` });
t.check('P2 summons/ring bullets', minions > 0, minions);
// final
await t.game((s) => { s.run.nextFireAtMs = 1e12; s.boss.health = { ...s.boss.health, hp: s.boss.health.maxHp * 0.25 + 1, phase: 'P2', invulnUntilMs: 0 }; s.onBossDamaged(s.boss.hit(2, s.run.elapsedMs)); return 1; });
await t.sleep(400);
await t.game((s) => { s.run.nextFireAtMs = 1e12; s.playerBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true)); return 1; }); // hold fire so the boss survives the observation
await t.sleep(2600);
const fin = await t.game((s) => ({ phase: s.boss.health.phase, bullets: s.enemyBullets.countActive(true), label: s.bossBar.label.text,
  big: s.enemyBullets.getChildren().filter((b) => b.active && b.texture.key === 'bullet-enemy-large').length }));
await t.page.screenshot({ path: `${OUT}/boss-gunship-final.png` });
t.check('FINAL spiral', fin.phase === 'FINAL' && fin.bullets > 20 && fin.label.endsWith('FINAL'), fin);
t.check('FINAL ring adds a ring of big bullets (8; the upper ones have left the screen by now)', fin.big >= 3, fin);
const fps = [];
for (let i = 0; i < 8; i++) { await t.sleep(1000); fps.push(await t.page.evaluate(() => Math.round(window.__SKY_GAME__.loop.actualFps))); }
t.check('FINAL fps', Math.min(...fps) >= 55, fps.join(','));
// ultimate on boss: -10%
const u = await t.game((s) => { s.boss.health = { ...s.boss.health, invulnUntilMs: 0 }; const before = s.boss.health.hp; s.run.ultGauge = 100; return { before, max: s.boss.health.maxHp }; });
await t.page.keyboard.press('Space');
await t.sleep(30);
const u2 = await t.game((s) => s.boss ? s.boss.health.hp : -1);
t.check('ultimate deals 10% max HP', u2 > 0 && u.before - u2 >= u.max * 0.1 - 0.001 && u.before - u2 < u.max * 0.1 + 5, { ...u, after: u2 });
// defeat
const k0 = await t.game((s) => { s.boss.health = { ...s.boss.health, hp: 1, invulnUntilMs: 0 }; s.run.nextFireAtMs = 0; return s.run.kills; });
// straight shots: keep standing under the (strafing) boss
// the wider field lets the boss strafe farther: give the shots up to 3s (stop as soon as it dies)
for (let i = 0; i < 20; i++) { const alive = await t.game((s) => { if (s.boss) s.player.setPosition(s.boss.sprite.x, 650); return s.boss !== null; }); if (!alive) break; await t.sleep(150); }
const dead = await t.game((s) => ({ boss: s.boss === null ? null : 'alive', kills: s.run.kills, bossScore: s.run.bossScore, bar: s.bossBar.g.visible, hpY: s.hud.hpText.y, p: s.diff.pressure, t: s.run.elapsedMs }));
t.check('defeat: boss score +5000 (n=1), bar hidden, HUD restored', dead.boss === null && dead.bossScore >= 5000 && dead.kills < k0 + 100 && !dead.bar && dead.hpY === 10, { k0, ...dead });
// shatter: the boss breaks into pieces with the coins (6 for the dragon, 4 for the drawn boss) and a round blood burst
const pieces0 = await t.game((s) => s.children.list.filter((o) => o.getData && o.getData('bossPiece')).length);
const breakFx = await t.game((s) => s.bloodBurst.getAliveParticleCount());
await t.page.screenshot({ path: `${OUT}/boss-shatter.png` });
const afterKill = await t.page.evaluate(async () => {
  const s = window.__SKY_GAME__.scene.getScene('Game');
  return { p: s.diff.pressure, inCycle: s.prevCycleTime.inCycleMs, sinceKill: s.run.elapsedMs - s.run.lastBossKillAtMs, boss: s.boss };
});
t.check('after the first boss dies: 2s breather at 1.0, cycle clock at its 35s mark', afterKill.boss === null && afterKill.sinceKill < 2000 && Math.abs(afterKill.p - 1.0) < 0.01 && afterKill.inCycle >= 35000 && afterKill.inCycle < 38000, afterKill);
await t.sleep(1400);
const pieces1 = await t.game((s) => s.children.list.filter((o) => o.getData && o.getData('bossPiece')).length);
t.check('boss death: limbs fly apart (6 dragon / 4 drawn) with a round blood burst, clear within 1.4s', (pieces0 === 6 || pieces0 === 4) && breakFx >= 60 && pieces1 === 0, { pieces0, breakFx, pieces1 });
// restart → no boss
await t.game((s) => { s.run.health = { hp: 1, invincibleUntilMs: 0, shield: false }; s.damagePlayer(); return 1; });
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('GameOver'));
await t.page.keyboard.press('Enter');
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('Game'));
await t.sleep(300);
t.check('restart has no boss', (await t.game((s) => s.boss === null && !s.bossBar.g.visible && s.hud.hpText.y === 10)));
await t.finish();
