// Ultimate gauge charge, R usage, kill credit, invincibility, bullets kept.
import { open, OUT } from './lib.mjs';
const t = await open();
await t.start();
await t.game((s) => { s.run.health.invincibleUntilMs = 1e12; return 1; });
await t.sleep(2000);
const g1 = await t.game((s) => s.run.ultGauge);
t.check('time charges ~1%/s', g1 > 1.5 && g1 < 3, g1);
await t.page.keyboard.press('r');
await t.sleep(100);
const notUsed = await t.game((s) => s.run.ultGauge);
t.check('R below 100% does nothing', notUsed >= g1, notUsed);
// let enemies come, then fire ultimate
await t.game((s) => { s.run.elapsedMs = 60000; s.run.health.invincibleUntilMs = 1e12; return 1; });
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
// Space check first: counting on-screen enemies must happen right before R, or some leave the screen in between
await t.page.keyboard.press('Space');
await t.sleep(50);
const spaceGauge = await t.game((s) => s.run.ultGauge);
t.check('Space does not fire the ultimate', spaceGauge >= 99, spaceGauge);
await t.game((s) => { s.run.health.invincibleUntilMs = 0; return 1; });
const before = await t.game((s) => ({
  onScreen: s.enemies.getChildren().filter((e) => e.active && e.y >= -20 && e.y <= 820 && e.getData('state').kind !== 'sniper').length,
  kills: s.run.kills, bullets: s.enemyBullets.countActive(true), ready: s.hud.ultReady.visible, readyText: s.hud.ultReady.text,
}));
await t.page.keyboard.press('r');
await t.sleep(50);
const after = await t.game((s) => ({
  onScreen: s.enemies.getChildren().filter((e) => e.active && e.y >= -20 && e.y <= 820 && e.getData('state').kind !== 'sniper').length,
  kills: s.run.kills, gauge: s.run.ultGauge, inv: s.run.health.invincibleUntilMs - s.run.elapsedMs,
  bullets: s.enemyBullets.countActive(true), flash: s.hud.flashText.text,
}));
const sniperAlive = await t.game((s, id) => s.enemies.getChildren().some((e) => e.active && e.getData('state').spawnId === id), sniperId);
t.check('R! shown at 100%', before.ready && before.readyText === 'R!', before);
t.check('ultimate clears on-screen enemies with kill credit', before.onScreen > 0 && after.onScreen === 0 && after.kills - before.kills >= before.onScreen, { before, after });
t.check('gauge reset, ~1.5s invincible', after.gauge < 1 && after.inv > 1300 && after.inv <= 1500, after);
// shockwave: rings spread from the cast point and are gone after ~1.2s
await t.sleep(250);
const wave = await t.game((s) => ({ visible: s.ultWave.visible, since: Math.round(s.run.elapsedMs - s.ultWaveAtMs), dx: Math.round(s.ultWaveX - s.player.x) }));
await t.page.screenshot({ path: `${OUT}/ultimate-wave.png` });
await t.sleep(1100);
const waveGone = await t.game((s) => s.ultWave.visible);
t.check('ultimate shockwave spreads then fades', wave.visible && wave.since > 200 && wave.since < 600 && waveGone === false, { wave, waveGone });
t.check('enemy bullets kept', before.bullets === 0 || after.bullets > 0, { before: before.bullets, after: after.bullets });
t.check('sniper survives the ultimate', sniperAlive, { sniperId });
// stored charges: usable below 100% (gauge untouched), a full gauge is spent first, label hidden at zero
await t.game((s) => { s.run.ultGauge = 30; s.run.ultCharges = 2; return 1; });
await t.sleep(50);
const c0 = await t.game((s) => ({ ready: s.hud.ultReady.visible, label: s.hud.ultChargeText.text, shown: s.hud.ultChargeText.visible }));
await t.page.keyboard.press('r');
await t.sleep(50);
const c1 = await t.game((s) => ({ charges: s.run.ultCharges, gauge: Math.floor(s.run.ultGauge), flash: s.hud.flashText.text }));
t.check('a stored charge fires the ultimate below 100% and keeps the gauge', c0.ready && c0.shown && c0.label === 'ULT ×2' && c1.charges === 1 && c1.gauge >= 30 && c1.flash === 'ULTIMATE!', { c0, c1 });
await t.game((s) => { s.run.ultGauge = 100; return 1; });
await t.page.keyboard.press('r');
await t.sleep(50);
const c2 = await t.game((s) => ({ charges: s.run.ultCharges, gauge: Math.floor(s.run.ultGauge) }));
t.check('a full gauge is spent before stored charges', c2.charges === 1 && c2.gauge < 1, c2);
await t.game((s) => { s.run.ultCharges = 0; return 1; });
await t.sleep(50);
const c3 = await t.game((s) => ({ shown: s.hud.ultChargeText.visible, ready: s.hud.ultReady.visible }));
t.check('charge label hidden at zero', c3.shown === false && c3.ready === false, c3);
await t.finish();
