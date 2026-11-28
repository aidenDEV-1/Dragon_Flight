// Weapon levels 1/6/11/16/20, P/S/H pickups, shield break, FPS at Lv20.
import { open, OUT } from './lib.mjs';
const t = await open();
await t.start();
await t.game((s) => { s.run.health.invincibleUntilMs = 1e12; s.player.setPosition(240, 700); return 1; });
for (const lv of [1, 6, 11, 16, 20]) {
  await t.game((s, lv) => { s.playerBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true)); s.run.powerLevel = lv; s.run.nextFireAtMs = 0; return 1; }, lv);
  await t.sleep(60);
  const n = await t.game((s) => s.playerBullets.countActive(true));
  const expected = { 1: 1, 6: 2, 11: 5, 16: 10, 20: 18 }[lv];
  t.check(`Lv${lv} shot count`, n >= expected && n % expected === 0, `active=${n} expected multiple of ${expected}`);
  await t.sleep(250);
  await t.page.screenshot({ path: `${OUT}/weapon-powerups-lv${lv}.png` });
}
// powerups: drop each kind on the player
for (const [kind, check] of [['shield', (s) => s.run.health.shield === true], ['heal', (s) => s.run.health.hp === 3], ['power', (s) => s.run.rapidFireUntilMs > s.run.elapsedMs]]) {
  await t.game((s, kind) => { const orig = Math.random; Math.random = () => ({ power: 0.1, shield: 0.7, heal: 0.9 })[kind]; s.dropPowerup(s.player.x, s.player.y - 30); Math.random = orig; return 1; }, kind);
  await t.sleep(500);
  const st = await t.game((s) => ({ shield: s.run.health.shield, hp: s.run.health.hp, rapid: s.run.rapidFireUntilMs - s.run.elapsedMs, flash: s.hud.flashText.text, power: s.hud.powerText.text, ring: s.shieldRing.visible }));
  t.check(`pickup ${kind}`, kind === 'shield' ? st.shield && st.ring && st.flash === 'SHIELD!' : kind === 'heal' ? st.flash === 'HP FULL' : st.rapid > 4000 && st.flash === 'RAPID FIRE!' && st.power === 'Lv MAX ⚡', st);
}
await t.page.screenshot({ path: `${OUT}/weapon-powerups-shield.png` });
// shield absorbs a hit
await t.game((s) => { s.run.health = { ...s.run.health, invincibleUntilMs: 0 }; s.damagePlayer(); return 1; });
const after = await t.game((s) => ({ hp: s.run.health.hp, shield: s.run.health.shield, ring: s.shieldRing.visible }));
await t.sleep(50);
const ring = await t.game((s) => s.shieldRing.visible);
t.check('shield absorbs hit', after.hp === 3 && !after.shield && !ring, after);
// FPS at Lv20
await t.game((s) => { s.run.powerLevel = 20; s.run.health.invincibleUntilMs = 1e12; return 1; });
const fps = [];
for (let i = 0; i < 10; i++) { await t.sleep(1000); fps.push(await t.page.evaluate(() => Math.round(window.__SKY_GAME__.loop.actualFps))); }
t.check('Lv20 fps', Math.min(...fps) >= 55, fps.join(','));
await t.finish();
