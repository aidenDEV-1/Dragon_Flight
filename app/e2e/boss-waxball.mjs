// Waxball boss (2nd): stage blend and flattening, wax chips instead of blood, crushed flat then pops on death.
import { open, OUT, setTime } from './lib.mjs';
const t = await open();
await t.start();
await t.game((s) => { s.run.spawnAccumulatorMs = -1e12; s.run.health.invincibleUntilMs = 1e12; s.run.nextFireAtMs = 1e12; return 1; });
await setTime(t, 254500, 254000); // cycle 1: boss at 180000 + 75000
await t.sleep(1000);
const b = await t.game((s) => {
  const img = s.boss.waxImages[0];
  return { kind: s.boss?.kind, max: s.boss?.health.maxHp, label: s.bossBar.label.text, visible: s.boss.sprite.visible, imgs: s.boss.waxImages.length,
    key: img.texture.key, w: Math.round(img.displayWidth), circle: s.boss.sprite.body.isCircle, r: Math.round(s.boss.sprite.body.halfWidth) };
});
await t.page.screenshot({ path: `${OUT}/waxball-spawn.png` });
t.check('2nd boss is the waxball (525 HP), drawn by two stage images over a hidden circle body',
  b.kind === 'W' && b.max === 525 && b.label.startsWith('왁뿌볼') && !b.visible && b.imgs === 2 && (b.key === 'boss-waxball-1' || b.key === 'boss-w') && b.w === 210 && b.circle && b.r === 92, b);
await t.game((s) => { s.boss.timers.waxNext = 1e12; return 1; }); // no attacks for now (a phase change restarts them)
const wax = (k) => t.game((s, a) => s.waxShots.count(a ?? undefined), k ?? null);
await t.sleep(2200); // entering
// wax chips, no blood: stand under it and shoot
await t.game((s) => { s.player.setPosition(s.boss.sprite.x, 650); s.run.nextFireAtMs = 0; return 1; });
// the shots need ~0.7s to reach it from y 650; chips live under 0.4s, so wait for them instead of sampling once
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.getScene('Game').waxChips.getAliveParticleCount() > 0, null, { timeout: 3000, polling: 'raf' }).catch(() => {});
const hit = await t.game((s) => ({ chips: s.waxChips.getAliveParticleCount(), blood: s.blood.getAliveParticleCount(), squish: s.run.elapsedMs - s.boss.squishAtMs, hp: s.boss.health.hp, max: s.boss.health.maxHp }));
await t.page.screenshot({ path: `${OUT}/waxball-hit.png` });
t.check('hits throw short wax chips (no blood) and squeeze the ball', hit.chips > 0 && hit.blood === 0 && hit.squish < 400 && hit.hp < hit.max, hit);
const stopMs = await t.game((s) => { s.run.nextFireAtMs = 1e12; s.playerBullets.getChildren().forEach((x) => x.active && x.disableBody(true, true)); return s.run.elapsedMs; });
// judged on game time: under load 0.4s of wall time can be less game time
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.getScene('Game').waxChips.getAliveParticleCount() === 0, null, { timeout: 3000, polling: 'raf' }).catch(() => {});
const life = await t.game((s, a) => ({ alive: s.waxChips.getAliveParticleCount(), gameMs: Math.round(s.run.elapsedMs - a) }), stopMs);
t.check('the chips are gone within 0.4s', life.alive === 0 && life.gameMs <= 450, life);
// a wax shard hurts
const hp0 = await t.game((s) => { s.run.health = { ...s.run.health, invincibleUntilMs: 0, shield: false }; s.waxShots.fireShard(s.player.x, s.player.y - 30, 0, 200); return s.run.health.hp; });
await t.sleep(250);
const shardHit = { hp0, hp: await t.game((s) => s.run.health.hp), shards: await wax('shard') };
await t.game((s) => { s.run.health = { ...s.run.health, invincibleUntilMs: 1e12 }; return 1; });
t.check('a wax shard hurts the player and is gone', shardHit.hp === hp0 - 1 && shardHit.shards === 0, shardHit);
// shell fan
await t.game((s) => { s.waxShots.clear(); s.boss.waxIndex = 0; s.boss.timers.waxNext = s.run.elapsedMs; return 1; });
await t.sleep(150);
const tele = await t.game((s) => s.hazards.telegraphs.length);
const fan0 = await wax('shard');
t.check('shell fan: 5 pink lines first', tele === 5 && fan0 === 0, { tele, fan0 });
await t.sleep(800);
const fan1 = await t.game((s) => ({ n: s.waxShots.count('shard'), spun: s.waxShots.group.getChildren().some((x) => x.active && x.rotation !== 0) }));
t.check('then 5 spinning shards', fan1.n === 5 && fan1.spun, fan1);
await t.sleep(300); // out from under the ball
await t.page.screenshot({ path: `${OUT}/waxball-fan.png` });
await t.sleep(250);
const fan2 = await wax('shard');
t.check('a second volley (10)', fan2 >= 9, fan2);
// wax capsule (waxIndex is 1 now)
await t.game((s) => { s.waxShots.clear(); s.boss.timers.waxNext = s.run.elapsedMs; return 1; });
await t.sleep(600);
const cap0 = await t.game((s) => { const c = s.waxShots.group.getChildren().find((x) => x.active && x.getData('wax').kind === 'capsule'); return { n: s.waxShots.count('capsule'), y: c?.y, top: s.boss.sprite.y + 40 }; });
t.check('capsule: one drops toward the player', cap0.n === 1 && cap0.y > cap0.top && cap0.y < cap0.top + 170, cap0);
await t.sleep(900);
const cap1 = await t.game((s) => { const c = s.waxShots.group.getChildren().find((x) => x.active && x.getData('wax').kind === 'capsule'); const d = c?.getData('wax').capsule; return { x: c?.x, y: c?.y, toY: d ? d.fromY + 170 : 0, want: Math.min(660, Math.max(60, s.player.x)) }; });
await t.page.screenshot({ path: `${OUT}/waxball-capsule.png` });
t.check('it hangs 170px below the mouth at the player x', Math.abs(cap1.y - cap1.toY) <= 2 && Math.abs(cap1.x - cap1.want) <= 2, cap1);
await t.sleep(800);
const split = { caps: await wax('capsule'), shards: await wax('shard') };
await t.page.screenshot({ path: `${OUT}/waxball-split.png` });
t.check('after two blinks it splits into 6 shards', split.caps === 0 && split.shards === 6, split);
await t.game((s) => { s.waxShots.clear(); s.boss.timers.waxNext = 1e12; return 1; });
// half hp: stage 3 shows, the ball is flatter
await t.game((s) => { s.damageBoss(s.boss.health.hp - s.boss.health.maxHp * 0.5, s.run.elapsedMs, true); return 1; });
await t.sleep(80);
const half = await t.game((s) => { const [lo] = s.boss.waxImages; return { lo: lo.texture.key, sx: lo.scaleX, sy: lo.scaleY, burst: s.waxBurst.getAliveParticleCount() }; });
await t.page.screenshot({ path: `${OUT}/waxball-half.png` });
t.check('50% hp: stage 3 image, flatter, a round chip burst', (half.lo === 'boss-waxball-3' || half.lo === 'boss-w') && half.sy < half.sx && half.burst > 0, half);
// two-sided press (P2 order: fan, capsule, press, ball)
const ratio0 = await t.game((s) => { s.waxShots.clear(); const [lo] = s.boss.waxImages; return lo.scaleX / lo.scaleY; });
await t.game((s) => { s.boss.waxIndex = 2; s.boss.timers.waxNext = s.run.elapsedMs; return 1; });
await t.sleep(300);
const pr = await t.game((s) => { const [lo] = s.boss.waxImages; return { at: s.boss.pressAtMs, ratio: lo.scaleX / lo.scaleY, warns: s.waxShots.warnCount(s.run.elapsedMs) }; });
t.check('press: the boss flattens and the danger zones light up', pr.at !== null && pr.ratio >= ratio0 * 1.1 && pr.warns === 1, { ratio0, pr });
await t.sleep(950);
const waves = await t.game((s) => s.waxShots.group.getChildren().filter((x) => x.active && x.getData('wax').kind === 'wave').map((x) => ({ x: x.x, w: x.displayWidth })).sort((p, q) => p.x - q.x));
await t.page.screenshot({ path: `${OUT}/waxball-press.png` });
const near = (v, w) => Math.abs(v - w) <= 2;
t.check('the first wave comes down in two pieces, the gap on the left',
  waves.length === 2 && near(waves[0].x, 83.5) && near(waves[1].x, 518.5) && near(waves[0].w, 167) && near(waves[1].w, 403), waves);
// a wave hurts and keeps going
const hpW = await t.game((s) => { s.waxShots.clear(); s.boss.timers.waxNext = 1e12; s.run.health = { ...s.run.health, invincibleUntilMs: 0, shield: false }; s.player.setPosition(100, 650); s.waxShots.sendWave([[0, 300]], 610, 220); return s.run.health.hp; });
await t.sleep(300);
const waveHit = { hpW, hp: await t.game((s) => s.run.health.hp), waves: await wax('wave') };
t.check('a wave hurts and keeps going', waveHit.hp === hpW - 1 && waveHit.waves === 1, waveHit);
// the gap is safe
const hpG = await t.game((s) => { s.waxShots.clear(); s.run.health = { ...s.run.health, invincibleUntilMs: 0, shield: false }; s.player.setPosition(242, 650); s.waxShots.sendWave([[0, 167], [317, 720]], 610, 220); return s.run.health.hp; });
await t.sleep(400);
const hpG1 = await t.game((s) => s.run.health.hp);
t.check('standing in the gap is safe', hpG1 === hpG, { hpG, hpG1 });
await t.game((s) => { s.run.health = { ...s.run.health, invincibleUntilMs: 1e12 }; s.waxShots.clear(); return 1; });
// the bouncing waxball
await t.game((s) => { s.player.setPosition(120, 650); s.waxShots.clear(); s.boss.waxIndex = 3; s.boss.timers.waxNext = s.run.elapsedMs; return 1; });
await t.sleep(150);
const ball = await t.game((s) => { const b = s.waxShots.group.getChildren().find((x) => x.active && x.getData('wax').kind === 'ball'); const d = b?.getData('wax').ball; return { n: s.waxShots.count('ball'), vx: d?.vx, vy: d?.vy, key: b?.texture.key, w: b?.displayWidth }; });
t.check('ball: one complete waxball flies down-left toward the player',
  ball.n === 1 && ball.vx < 0 && ball.vy > 0 && (ball.key === 'boss-waxball-1' || ball.key === 'boss-w') && ball.w >= 28 && ball.w <= 34, ball);
await t.game((s) => { s.boss.waxIndex = 3; s.boss.timers.waxNext = s.run.elapsedMs; return 1; });
await t.sleep(50);
const one = await wax('ball');
t.check('P2 keeps one ball at a time', one === 1, one);
await t.game((s) => { s.boss.timers.waxNext = 1e12; const b = s.waxShots.group.getChildren().find((x) => x.active && x.getData('wax').kind === 'ball'); const d = b.getData('wax'); d.ball = { ...d.ball, x: d.ball.r + 2 }; return 1; });
await t.sleep(100);
const bounce = await t.game((s) => { const b = s.waxShots.group.getChildren().find((x) => x.active && x.getData('wax').kind === 'ball'); return b ? { vx: b.getData('wax').ball.vx, r: b.getData('wax').ball.r } : null; });
await t.page.screenshot({ path: `${OUT}/waxball-ball.png` });
t.check('it bounces off the wall and grows', bounce && bounce.vx > 0 && bounce.r > 14 * 1.25, bounce);
// FINAL phase fps
await t.game((s) => { s.waxShots.clear(); s.boss.health = { ...s.boss.health, hp: s.boss.health.maxHp * 0.2, phase: 'P2', invulnUntilMs: 0 }; s.onBossDamaged(s.boss.hit(1, s.run.elapsedMs)); return 1; });
const fps = [];
for (let i = 0; i < 8; i += 1) { await t.sleep(1000); fps.push(Math.round(await t.game((s) => s.game.loop.actualFps))); }
const finalInfo = await t.game((s) => ({ phase: s.boss.health.phase, shots: s.waxShots.count() }));
await t.page.screenshot({ path: `${OUT}/waxball-final.png` });
t.check('FINAL waxball fps', finalInfo.phase === 'FINAL' && Math.min(...fps) >= 55, { fps, finalInfo });
// death: crushed flat, then the pop
await t.game((s) => { s.boss.timers.waxNext = s.run.elapsedMs; return 1; }); // an attack under way
await t.sleep(200);
const coins0 = await t.game((s) => s.coins.countActive(true));
await t.game((s) => { s.onBossDamaged(s.boss.hit(99999, s.run.elapsedMs, true)); return 1; });
await t.sleep(300);
const crush = await t.game((s) => { const img = s.children.list.find((o) => o.getData && o.getData('waxPop')); return { boss: s.boss, img: !!img, ratio: img ? img.scaleX / img.scaleY : 0, coins: s.coins.countActive(true), wax: s.waxShots.count(), tele: s.hazards.telegraphs.length }; });
await t.page.screenshot({ path: `${OUT}/waxball-crush.png` });
t.check('death: crushed flat first (no coins yet), its shots vanish', crush.boss === null && crush.img && crush.ratio > 1.5 && crush.coins === coins0 && crush.wax === 0 && crush.tele === 0, { coins0, crush });
await t.sleep(300);
const pop = await t.game((s) => ({ img: s.children.list.some((o) => o.getData && o.getData('waxPop')), pieces: s.children.list.filter((o) => o.getData && o.getData('bossPiece')).length, burst: s.waxBurst.getAliveParticleCount(), coins: s.coins.countActive(true) }));
await t.page.screenshot({ path: `${OUT}/waxball-pop.png` });
t.check('then it pops: no crushed image, 4 shell pieces, a wax burst, coins drop', !pop.img && pop.pieces === 4 && pop.burst >= 40 && pop.coins > coins0, pop);
await t.finish();
