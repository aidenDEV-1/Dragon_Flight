// Weapon levels 1/4/6/9/14/17/21 (straight lines), P/S/H pickups, shield break, FPS at Lv21.
import { open, OUT } from './lib.mjs';
const t = await open();
await t.start();
await t.game((s) => { s.run.health.invincibleUntilMs = 1e12; s.player.setPosition(240, 700); return 1; });
for (const lv of [1, 4, 6, 9, 14, 17, 21]) {
  await t.game((s, lv) => { s.playerBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true)); s.run.powerLevel = lv; s.run.nextFireAtMs = 0; return 1; }, lv);
  await t.sleep(60);
  const st = await t.game((s) => {
    const bs = s.playerBullets.getChildren().filter((b) => b.active && !b.getData('pet'));
    return { n: bs.length, straight: bs.every((b) => b.body.velocity.x === 0), keys: [...new Set(bs.map((b) => b.texture.key))], leaves: bs.filter((b) => b.texture.key === 'bullet-leaf').length, spread: bs.length ? Math.round(Math.max(...bs.map((b) => b.x)) - Math.min(...bs.map((b) => b.x))) : 0 };
  });
  const expected = { 1: 1, 4: 3, 6: 5, 9: 3, 14: 5, 17: 4, 21: 5 }[lv];
  const breath = (k) => k.startsWith('bullet-crescent') || k.startsWith('bullet-dragon');
  t.check(`Lv${lv} shot count, straight, look`, st.n >= expected && st.n % expected === 0 && st.straight && st.keys.every((k) => breath(k) === (lv >= 9)), { ...st, expected });
  if (lv === 4 || lv === 6) t.check(`Lv${lv} has green leaf shots`, st.leaves > 0 && st.leaves % (lv === 4 ? 2 : 4) === 0, st);
  if (lv === 14) t.check('Lv14 violet breath spans ±56px', st.spread >= 108 && st.spread <= 116, st);
  if (lv === 17) t.check('Lv17: 4 dragon capsules as wide as Lv16 (±52.5px)', st.keys.includes('bullet-dragon-17') && st.spread >= 102 && st.spread <= 108, st);
  if (lv === 21) t.check('Lv21 uses the brightest dragon capsules', st.keys.includes('bullet-dragon-21'), st);
  await t.sleep(250);
  await t.page.screenshot({ path: `${OUT}/weapon-powerups-lv${lv}.png` });
}
await t.game((s) => { s.run.powerLevel = 21; return 1; });
// no pet before the pet evolution (the Lv17-21 pet was removed)
await t.sleep(1200);
const noPet = await t.game((s) => ({ pet: s.pet.visible, shots: s.playerBullets.getChildren().filter((b) => b.active && b.getData('pet')).length }));
t.check('no pet at Lv21 (pets come only with the Lv22 pet evolution)', !noPet.pet && noPet.shots === 0, noPet);
await t.game((s) => { s.run.powerLevel = 24; return 1; }); // pet evolution (lib.mjs): left pet 5 shots
// pets ignore enemies: one enemy on the far left → pet shots still fly straight up
await t.page.evaluate(async () => {
  const s = window.__SKY_GAME__.scene.getScene('Game');
  s.enemies.getChildren().forEach((e) => e.active && e.disableBody(true, true));
  s.playerBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true));
  s.run.spawnAccumulatorMs = -1e12;
  const mod = await import('/src/entities/enemies.ts');
  const e = mod.spawnShip(s.world, 'defender', { x: 40, y: 300 });
  e.setVelocity(0, 0);
  s.nextPetVolleyAtMs = 0;
  return 1;
});
await t.sleep(150);
const petV = await t.game((s) => s.playerBullets.getChildren().filter((b) => b.active && b.getData('pet')).map((b) => ({ vx: Math.round(b.body.velocity.x), vy: Math.round(b.body.velocity.y) })));
t.check('pet shots fly straight up even with an enemy to the side', petV.length >= 5 && petV.every((v) => v.vx === 0 && v.vy === -600), petV);
// pet evolution: a second pet on the right with 3 shots at Lv22
await t.game((s) => { s.run.evolution = 'pet'; s.run.powerLevel = 22; return 1; });
await t.sleep(1200);
const pet2 = await t.game((s) => ({ visible: s.pet2.visible, dx: Math.round(s.pet2.x - s.player.x) }));
await t.page.screenshot({ path: `${OUT}/weapon-powerups-pet2.png` });
t.check('pet evolution adds a second pet on the right', pet2.visible && Math.abs(pet2.dx - 34) < 8, pet2);
await t.game((s) => { s.enemies.getChildren().forEach((e) => e.active && e.disableBody(true, true)); s.run.powerLevel = 31; s.run.spawnAccumulatorMs = 0; return 1; }); // one below max: P icons and normal weights (the diamond check sets Lv32)
// item icons: 28px boxes for every kind, upright (no spin)
const icons = await t.game((s) => {
  // stray drops (enemy kills earlier in the suite) would add bodies to the count below
  s.powerups.getChildren().forEach((p) => p.active && p.disableBody(true, true));
  s.run.spawnAccumulatorMs = -1e12;
  const out = {};
  for (const [kind, r, x] of [['power', 0.1, 60], ['shield', 0.7, 100], ['heal', 0.9, 140], ['ult', 0.99, 180]]) {
    const orig = Math.random; Math.random = () => r; s.dropPowerup(x, 100); Math.random = orig;
    const p = s.powerups.getChildren().filter((q) => q.active).pop();
    out[kind] = { key: p.texture.key, w: p.width, h: p.height, bw: p.body.width, bh: p.body.height, spin: p.body.angularVelocity, rot: p.rotation };
  }
  return out;
});
await t.sleep(300);
// arcade re-sizes a body for the sprite scale on the next physics step: read the bodies after it
const itemBodies = await t.game((s) => s.powerups.getChildren().filter((p) => p.active).map((p) => ({ bw: p.body.width, bh: p.body.height })));
await t.page.screenshot({ path: `${OUT}/items-icons.png` });
await t.game((s) => { s.powerups.getChildren().forEach((p) => p.active && p.disableBody(true, true)); s.run.spawnAccumulatorMs = 0; return 1; });
t.check('item icons (incl. ULT) are upright 28px boxes drawn 1.3x', icons.ult.key === 'powerup-ult' && Object.values(icons).every((i) => i.w === 56 && i.h === 56 && i.spin === 0 && i.rot === 0) && itemBodies.length === 4 && itemBodies.every((b) => Math.abs(b.bw - 36.4) < 0.01 && Math.abs(b.bh - 36.4) < 0.01), { icons, itemBodies });
// items follow the ship like coins once within 60px; far items keep falling straight
await t.game((s) => {
  s.powerups.getChildren().forEach((p) => p.active && p.disableBody(true, true));
  const orig = Math.random; Math.random = () => 0.9; // heal
  s.dropPowerup(s.player.x + 45, s.player.y - 30); // ~54px away: inside the magnet
  s.dropPowerup(60, 100); // far away
  Math.random = orig;
  return 1;
});
await t.sleep(400);
const mag = await t.game((s) => {
  const left = s.powerups.getChildren().filter((p) => p.active);
  return { n: left.length, rest: left.map((p) => ({ x: Math.round(p.x), vx: p.body.velocity.x, magnet: p.getData('magnet') })) };
});
t.check('near items are pulled in, far items keep falling', mag.n === 1 && mag.rest[0].x === 60 && mag.rest[0].vx === 0 && mag.rest[0].magnet === false, mag);
await t.game((s) => { s.powerups.getChildren().forEach((p) => p.active && p.disableBody(true, true)); return 1; });
// powerups: drop each kind on the player
for (const [kind, check] of [['shield', (s) => s.run.health.shield === true], ['heal', (s) => s.run.health.hp === 3], ['power', (s) => s.run.powerLevel === 32]]) {
  await t.game((s, kind) => { const orig = Math.random; Math.random = () => ({ power: 0.1, shield: 0.7, heal: 0.9 })[kind]; s.dropPowerup(s.player.x, s.player.y - 30); Math.random = orig; return 1; }, kind);
  await t.sleep(500);
  const st = await t.game((s) => ({ shield: s.run.health.shield, hp: s.run.health.hp, rapid: s.run.rapidFireUntilMs - s.run.elapsedMs, flash: s.hud.flashText.text, power: s.hud.powerText.text, ring: s.shieldRing.visible }));
  t.check(`pickup ${kind}`, kind === 'shield' ? st.shield && st.ring && st.flash === 'SHIELD!' : kind === 'heal' ? st.flash === 'HP FULL' : st.flash === 'POWER UP!' && st.power === 'Lv MAX', st);
}
await t.page.screenshot({ path: `${OUT}/weapon-powerups-shield.png` });
// ULT item: stores one charge
await t.game((s) => { s.run.ultCharges = 0; const orig = Math.random; Math.random = () => 0.99; s.dropPowerup(s.player.x, s.player.y - 30); Math.random = orig; return 1; });
await t.sleep(500);
const ultPick = await t.game((s) => ({ charges: s.run.ultCharges, flash: s.hud.flashText.text, label: s.hud.ultChargeText.text }));
t.check('pickup ult stores a charge', ultPick.charges === 1 && ultPick.flash === 'ULT +1' && ultPick.label === 'ULT ×1', ultPick);
// shield absorbs a hit
await t.game((s) => { s.run.health = { ...s.run.health, invincibleUntilMs: 0 }; s.damagePlayer(); return 1; });
const after = await t.game((s) => ({ hp: s.run.health.hp, shield: s.run.health.shield, ring: s.shieldRing.visible }));
await t.sleep(50);
const ring = await t.game((s) => s.shieldRing.visible);
t.check('shield absorbs hit', after.hp === 3 && !after.shield && !ring, after);
// max level (Lv32): a P roll drops a coin-sized diamond worth 5 coins instead of P
const dia = await t.game((s) => {
  s.coins.getChildren().forEach((c) => c.active && c.disableBody(true, true));
  s.powerups.getChildren().forEach((p) => p.active && p.disableBody(true, true));
  s.run.powerLevel = 32;
  const c0 = s.run.coins;
  const orig = Math.random; Math.random = () => 0.1;
  s.dropPowerup(120, 200); // far away: stays for the screenshot
  s.dropPowerup(s.player.x, s.player.y - 30);
  Math.random = orig;
  const far = s.coins.getChildren().find((c) => c.active && Math.abs(c.x - 120) < 10);
  return { c0, key: far?.texture.key, w: far?.width, h: far?.height, value: far?.getData('value'), p: s.powerups.countActive(true) };
});
await t.page.screenshot({ path: `${OUT}/items-diamond.png` });
await t.sleep(500);
const dia2 = await t.game((s) => ({ coins: s.run.coins, flash: s.hud.flashText.text }));
t.check('Lv32 P roll drops a coin-sized diamond worth 5', dia.key === 'diamond' && dia.w === 36 && dia.h === 36 && dia.value === 5 && dia.p === 0 && dia2.coins - dia.c0 === 5 && dia2.flash === 'DIAMOND +5', { ...dia, ...dia2 });
await t.game((s) => { s.coins.getChildren().forEach((c) => c.active && c.disableBody(true, true)); return 1; });
// P level caps: Lv6 before the first boss; falling P count toward the cap; the extra P becomes one coin
const capped = await t.game((s) => {
  s.powerCapOn = true;
  s.powerups.getChildren().forEach((p) => p.active && p.disableBody(true, true));
  s.coins.getChildren().forEach((c) => c.active && c.disableBody(true, true));
  s.run.bossesDefeated = 0;
  s.run.powerLevel = 5;
  const orig = Math.random; Math.random = () => 0.1; // power
  s.dropPowerup(240, 100);
  s.dropPowerup(280, 100);
  Math.random = orig;
  const r = { boss: !!s.boss, power: s.powerups.getChildren().filter((p) => p.active && p.getData('kind') === 'power').length, coins: s.coins.countActive(true) };
  s.run.bossesDefeated = 1; // stage cap 17: Lv5 + 1 falling is fine
  Math.random = () => 0.1; s.dropPowerup(320, 100); Math.random = orig;
  r.after = s.powerups.getChildren().filter((p) => p.active && p.getData('kind') === 'power').length;
  s.powerups.getChildren().forEach((p) => p.active && p.disableBody(true, true));
  s.run.bossesDefeated = 0;
  s.powerCapOn = false;
  return r;
});
t.check('P level cap: second P before boss 1 becomes a coin', !capped.boss && capped.power === 1 && capped.coins === 1 && capped.after === 2, capped);
// evolution picker: Lv21 + P opens three cards; clicking the middle one (beam) applies Lv22 and resumes
await t.game((s) => {
  s.powerups.getChildren().forEach((p) => p.active && p.disableBody(true, true));
  s.run.evolution = null; s.run.powerLevel = 21; s.player.setPosition(240, 700);
  const orig = Math.random; Math.random = () => 0.1; s.dropPowerup(240, 670); Math.random = orig;
  return 1;
});
await t.sleep(400);
const pick0 = await t.game((s) => ({ picking: s.evolutionPicking, shown: s.evoLayer.visible, lv: s.run.powerLevel, paused: s.physics.world.isPaused, ms: s.run.elapsedMs }));
await t.page.screenshot({ path: `${OUT}/evolution-cards.png` });
await t.sleep(200);
const frozen = await t.game((s) => s.run.elapsedMs);
await t.page.mouse.click(360, 400); // middle card = beam
await t.sleep(250);
const pick1 = await t.game((s) => {
  const bs = s.playerBullets.getChildren().filter((b) => b.active && b.texture.key.startsWith('bullet-beam'));
  return { picking: s.evolutionPicking, shown: s.evoLayer.visible, lv: s.run.powerLevel, evo: s.run.evolution, beams: bs.length, vy: bs[0] ? Math.round(bs[0].body.velocity.y) : null };
});
t.check('Lv22 opens the evolution cards and freezes the game', pick0.picking && pick0.shown && pick0.lv === 21 && pick0.paused && frozen === pick0.ms, { pick0, frozen });
t.check('clicking a card applies the evolution (beam: two fast beams)', !pick1.picking && !pick1.shown && pick1.lv === 22 && pick1.evo === 'beam' && pick1.beams >= 2 && pick1.vy === -900, pick1);
await t.page.screenshot({ path: `${OUT}/evolution-beam.png` });
// keyboard: Lv21 + P opens the cards again; pressing 3 picks the right card (ult)
await t.game((s) => {
  s.powerups.getChildren().forEach((p) => p.active && p.disableBody(true, true));
  s.run.evolution = null; s.run.powerLevel = 21; s.run.ultCharges = 0; s.player.setPosition(240, 700);
  const orig = Math.random; Math.random = () => 0.1; s.dropPowerup(240, 670); Math.random = orig;
  return 1;
});
await t.sleep(400);
const kbPick0 = await t.game((s) => s.evolutionPicking);
await t.page.keyboard.press('Digit3');
await t.sleep(150);
const kbPick1 = await t.game((s) => ({ picking: s.evolutionPicking, lv: s.run.powerLevel, evo: s.run.evolution, charges: s.run.ultCharges }));
t.check('key 3 picks the ult evolution', kbPick0 && !kbPick1.picking && kbPick1.lv === 22 && kbPick1.evo === 'ult' && kbPick1.charges === 1, { kbPick0, kbPick1 });
await t.game((s) => { s.run.evolution = 'pet'; return 1; });
// one ULT item is guaranteed before the 2nd boss: 20s after the 1st kill if none has dropped
await t.game((s) => {
  s.powerups.getChildren().forEach((p) => p.active && p.disableBody(true, true));
  s.run.ultDropped = false;
  s.run.bossesDefeated = 1;
  s.run.lastBossKillAtMs = s.run.elapsedMs - 19000; // 1s before the mark
  s.ultGuaranteeOn = true;
  s.player.setPosition(360, 700);
  return 1;
});
await t.sleep(200);
const ug0 = await t.game((s) => ({ dropped: s.run.ultDropped, ults: s.powerups.getChildren().filter((p) => p.active && p.getData('kind') === 'ult').length }));
await t.game((s) => { s.run.lastBossKillAtMs = s.run.elapsedMs - 20500; return 1; });
await t.sleep(300);
const ug1 = await t.game((s) => ({ dropped: s.run.ultDropped, ults: s.powerups.getChildren().filter((p) => p.active && p.getData('kind') === 'ult').length }));
await t.sleep(300);
const ug2 = await t.game((s) => s.powerups.getChildren().filter((p) => p.active && p.getData('kind') === 'ult').length);
await t.game((s) => { s.ultGuaranteeOn = false; s.run.bossesDefeated = 0; s.run.lastBossKillAtMs = -Infinity; s.powerups.getChildren().forEach((p) => p.active && p.disableBody(true, true)); return 1; });
t.check('guaranteed ULT item 20s after the 1st kill, only once', !ug0.dropped && ug0.ults === 0 && ug1.dropped && ug1.ults === 1 && ug2 === 1, { ug0, ug1, ug2 });
// FPS at Lv21
await t.game((s) => { s.run.powerLevel = 21; s.run.health.invincibleUntilMs = 1e12; return 1; });
const fps = [];
for (let i = 0; i < 10; i++) { await t.sleep(1000); fps.push(await t.page.evaluate(() => Math.round(window.__SKY_GAME__.loop.actualFps))); }
t.check('Lv21 fps', Math.min(...fps) >= 55, fps.join(','));
await t.finish();
