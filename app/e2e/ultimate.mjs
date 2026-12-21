// Ultimate gauge charge, Space usage, kill credit, invincibility, bullets kept.
import { open, OUT, setTime } from './lib.mjs';
const t = await open();
await t.start();
// time charge alone: no spawns, no fire (each kill adds +2%), rate measured on game time (wall time drifts under load)
await t.game((s) => { s.run.health.invincibleUntilMs = 1e12; s.run.spawnAccumulatorMs = -1e12; s.run.nextFireAtMs = 1e12; return 1; });
const tc0 = await t.game((s) => ({ g: s.run.ultGauge, ms: s.run.elapsedMs }));
await t.sleep(2000);
const tc1 = await t.game((s) => ({ g: s.run.ultGauge, ms: s.run.elapsedMs }));
const g1 = tc1.g;
const perSec = ((tc1.g - tc0.g) * 1000) / Math.max(1, tc1.ms - tc0.ms);
t.check('time charges ~1%/s', perSec > 0.9 && perSec < 1.1 && tc1.ms - tc0.ms > 500, { perSec, gameMs: Math.round(tc1.ms - tc0.ms) });
await t.game((s) => { s.run.spawnAccumulatorMs = 0; s.run.nextFireAtMs = 0; return 1; });
await t.page.keyboard.press('Space');
await t.sleep(100);
const notUsed = await t.game((s) => s.run.ultGauge);
t.check('Space below 100% does nothing', notUsed >= g1, notUsed);
// let enemies come, then fire ultimate
await setTime(t, 60000); // the previous frame moves too: the 55s boss mark is not crossed
await t.game((s) => { s.run.health.invincibleUntilMs = 1e12; return 1; });
await t.sleep(4000);
const sniperId = await t.page.evaluate(async () => {
  const s = window.__SKY_GAME__.scene.getScene('Game');
  const mod = await import('/src/entities/enemies.ts');
  const e = mod.spawnShip(s.world, 'sniper');
  return e.getData('state').spawnId;
});
await t.game((s) => { s.run.ultGauge = 100; return 1; });
await t.sleep(700); // sniper entry
await t.page.screenshot({ path: `${OUT}/ultimate-ready.png` });
// Shift check first: counting on-screen enemies must happen right before Space, or some leave the screen in between
await t.page.keyboard.press('Shift');
await t.sleep(50);
const shiftGauge = await t.game((s) => s.run.ultGauge);
t.check('Shift does not fire the ultimate', shiftGauge >= 99, shiftGauge);
await t.page.keyboard.press('r');
await t.sleep(50);
const rGauge = await t.game((s) => s.run.ultGauge);
t.check('R no longer fires the ultimate', rGauge >= 99, rGauge);
// two parked enemy bullets far from the player: the ultimate must leave them (live bullets may leave the screen on their own under load)
await t.game((s) => {
  s.run.health.invincibleUntilMs = 0;
  window.__parked = [[40, 120], [680, 120]].map(([x, y]) => s.fireEnemyBullet({ x, y, angleRad: Math.PI / 2, speed: 0, size: 'small' }));
  return 1;
});
const before = await t.game((s) => ({
  onScreen: s.enemies.getChildren().filter((e) => e.active && e.y >= -20 && e.y <= 820 && e.getData('state').kind !== 'sniper').length,
  kills: s.run.kills, bullets: s.enemyBullets.countActive(true), ready: s.hud.ultReady.visible, readyText: s.hud.ultReady.text,
}));
await t.page.keyboard.press('Space');
await t.sleep(50);
const after = await t.game((s) => ({
  onScreen: s.enemies.getChildren().filter((e) => e.active && e.y >= -20 && e.y <= 820 && e.getData('state').kind !== 'sniper').length,
  kills: s.run.kills, gauge: s.run.ultGauge, inv: s.run.health.invincibleUntilMs - s.run.elapsedMs,
  bullets: s.enemyBullets.countActive(true), flash: s.hud.flashText.text, parked: window.__parked.filter((b) => b && b.active).length,
}));
const sniperAlive = await t.game((s, id) => s.enemies.getChildren().some((e) => e.active && e.getData('state').spawnId === id), sniperId);
t.check('SPACE! shown at 100%', before.ready && before.readyText === 'SPACE!', before);
t.check('ultimate clears on-screen enemies with kill credit', before.onScreen > 0 && after.onScreen === 0 && after.kills - before.kills >= before.onScreen, { before, after });
t.check('gauge reset, ~1.5s invincible', after.gauge < 1 && after.inv > 1300 && after.inv <= 1500, after);
// shockwave: rings spread from the cast point and are gone after ~1.2s
await t.sleep(250);
const wave = await t.game((s) => ({ visible: s.ultWave.visible, since: Math.round(s.run.elapsedMs - s.ultWaveAtMs), dx: Math.round(s.ultWaveX - s.player.x), flame: s.ultFlame.visible, flameY: Math.round(s.ultFlame.y - s.ultWaveY) }));
await t.page.screenshot({ path: `${OUT}/ultimate-wave.png` });
await t.sleep(1100);
const waveGone = await t.game((s) => s.ultWave.visible || s.ultFlame.visible);
t.check('ultimate shockwave and dragon flame rise, then fade', wave.visible && wave.flame && wave.flameY < -100 && wave.since > 200 && wave.since < 600 && waveGone === false, { wave, waveGone });
t.check('enemy bullets kept', after.parked === 2, { parked: after.parked, before: before.bullets, after: after.bullets });
await t.game(() => { window.__parked.forEach((b) => b && b.active && b.disableBody(true, true)); return 1; });
t.check('sniper survives the ultimate', sniperAlive, { sniperId });
// stored charges: usable below 100% (gauge untouched), a full gauge is spent first, label hidden at zero
await t.game((s) => { s.run.ultGauge = 30; s.run.ultCharges = 2; return 1; });
await t.sleep(50);
const c0 = await t.game((s) => ({ ready: s.hud.ultReady.visible, label: s.hud.ultChargeText.text, shown: s.hud.ultChargeText.visible }));
await t.page.keyboard.press('Space');
await t.sleep(50);
const c1 = await t.game((s) => ({ charges: s.run.ultCharges, gauge: Math.floor(s.run.ultGauge), flash: s.hud.flashText.text }));
t.check('a stored charge fires the ultimate below 100% and keeps the gauge', c0.ready && c0.shown && c0.label === 'ULT ×2' && c1.charges === 1 && c1.gauge >= 30 && c1.flash === 'ULTIMATE!', { c0, c1 });
await t.game((s) => { s.run.ultGauge = 100; return 1; });
await t.page.keyboard.press('Space');
await t.sleep(50);
const c2 = await t.game((s) => ({ charges: s.run.ultCharges, gauge: Math.floor(s.run.ultGauge) }));
t.check('a full gauge is spent before stored charges', c2.charges === 1 && c2.gauge < 1, c2);
await t.game((s) => { s.run.ultCharges = 0; return 1; });
await t.sleep(50);
const c3 = await t.game((s) => ({ shown: s.hud.ultChargeText.visible, ready: s.hud.ultReady.visible }));
t.check('charge label hidden at zero', c3.shown === false && c3.ready === false, c3);
// ult evolution: Lv22 bonus charge, faster gauge, bullet clear; Lv23/24 notices; Lv24 golden 5-ring wave
// isolate: no spawns or stray kills/drops (kill charge and P drops would skew the gauge and level checks)
await t.game((s) => {
  s.run.spawnAccumulatorMs = -1e12;
  s.enemies.getChildren().forEach((e) => e.active && e.disableBody(true, true));
  s.powerups.getChildren().forEach((p) => p.active && p.disableBody(true, true));
  s.run.nextBonusAtMs = Infinity;
  return 1;
});
await t.game((s) => { s.run.powerLevel = 21; s.run.ultCharges = 0; const o = Math.random; Math.random = () => 0.1; s.dropPowerup(s.player.x, s.player.y - 30); Math.random = o; return 1; });
await t.sleep(400);
const e22 = await t.game((s) => ({ lv: s.run.powerLevel, charges: s.run.ultCharges }));
t.check('reaching Lv22 applies the ult evolution with one stored charge', e22.lv === 22 && e22.charges === 1, e22);
await t.game((s) => { s.run.ultGauge = 0; return 1; });
await t.sleep(2000);
const g22 = await t.game((s) => s.run.ultGauge);
t.check('ult evolution charges faster (~1.5%/s)', g22 > 2.4 && g22 < 4.5, g22);
await t.game((s) => { for (let i = 0; i < 6; i++) s.fireEnemyBullet({ x: 100 + i * 50, y: 200, angleRad: Math.PI / 2, speed: 50, size: 'small' }); return 1; });
const b0 = await t.game((s) => s.enemyBullets.countActive(true));
await t.page.keyboard.press('Space');
await t.sleep(50);
const b1 = await t.game((s) => s.enemyBullets.countActive(true));
t.check('ult evolution clears enemy bullets', b0 >= 6 && b1 === 0, { b0, b1 });
await t.game((s) => { s.powerups.getChildren().forEach((p) => p.active && p.disableBody(true, true)); const o = Math.random; Math.random = () => 0.1; s.dropPowerup(s.player.x, s.player.y - 30); Math.random = o; return 1; });
await t.sleep(400);
const n23 = await t.game((s) => ({ lv: s.run.powerLevel, text: s.hud.bannerText.text, shown: s.hud.bannerText.visible }));
t.check('Lv23 shows the faint charge notice', n23.lv === 23 && n23.shown && n23.text === '궁극기 충전 X2', n23);
await t.game((s) => { const o = Math.random; Math.random = () => 0.1; s.dropPowerup(s.player.x, s.player.y - 30); Math.random = o; return 1; });
await t.sleep(400);
const n24 = await t.game((s) => ({ lv: s.run.powerLevel, text: s.hud.bannerText.text }));
await t.game((s) => { s.run.ultCharges = 1; return 1; });
await t.page.keyboard.press('Space');
await t.sleep(400);
const w24 = await t.game((s) => ({ final: s.ultWaveFinal, visible: s.ultWave.visible }));
await t.page.screenshot({ path: `${OUT}/ultimate-final-wave.png` });
t.check('Lv24 notice and golden final wave', n24.lv === 24 && n24.text === '궁극기 최종 진화' && w24.final && w24.visible, { n24, w24 });
await t.sleep(1700);
const gone = await t.game((s) => s.hud.bannerText.visible);
t.check('notice fades after ~1.5s', gone === false, gone);
// holding Space (OS key-repeat) spends one charge only
await t.game((s) => { s.run.ultGauge = 0; s.run.ultCharges = 3; return 1; });
await t.page.keyboard.down('Space');
await t.page.keyboard.down('Space'); // second keydown arrives with repeat=true
await t.sleep(50);
await t.page.keyboard.up('Space');
const held = await t.game((s) => s.run.ultCharges);
t.check('held Space uses one charge', held === 2, held);
await t.finish();
