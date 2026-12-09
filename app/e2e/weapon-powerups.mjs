// Weapon levels 1/4/6/9/14/17/21/25(wings) (straight lines), P/S/H pickups, shield break, FPS at Lv21.
import { open, OUT } from './lib.mjs';
const t = await open();
await t.start();
await t.game((s) => { s.run.health.invincibleUntilMs = 1e12; s.player.setPosition(240, 700); return 1; });
for (const lv of [1, 4, 6, 9, 14, 17, 21]) {
  await t.game((s, lv) => { s.playerBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true)); s.run.powerLevel = lv; s.run.nextFireAtMs = 0; return 1; }, lv);
  await t.sleep(60);
  const st = await t.game((s) => {
    const bs = s.playerBullets.getChildren().filter((b) => b.active);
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
// Lv25: Lv21 capsules + two violet wings fired together (wings outside, a bit lower; each has its own hitbox)
await t.game((s) => { s.playerBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true)); s.run.rapidFireUntilMs = 0; s.run.powerLevel = 25; s.run.nextFireAtMs = 0; return 1; });
await t.sleep(60);
const w25 = await t.game((s) => {
  const bs = s.playerBullets.getChildren().filter((b) => b.active);
  const wl = bs.find((b) => b.texture.key === 'bullet-wing-l');
  if (!wl) return { none: true, keys: [...new Set(bs.map((b) => b.texture.key))] };
  const v = wl.getData('shot').volleyId;
  const same = bs.filter((b) => b.getData('shot').volleyId === v);
  const caps = same.filter((b) => b.texture.key === 'bullet-dragon-21');
  const wr = same.find((b) => b.texture.key === 'bullet-wing-r');
  const cx = caps.reduce((a, b) => a + b.x, 0) / caps.length;
  const src = s.textures.get('bullet-wing-l').getSourceImage();
  return {
    n: same.length, caps: caps.length, dxl: Math.round(wl.x - cx), dxr: Math.round(wr.x - cx), dy: Math.round(wl.y - caps[0].y),
    bw: Math.round(wl.body.width), bh: Math.round(wl.body.height), tex: [src.width, src.height], vy: Math.round(wl.body.velocity.y), depth: wl.depth,
  };
});
await t.sleep(120);
await t.page.screenshot({ path: `${OUT}/weapon-powerups-lv25.png` });
t.check('Lv25: 5 capsules + 2 wings in one volley (±98px, 36px lower, behind)', w25.n === 7 && w25.caps === 5 && w25.dxl === -98 && w25.dxr === 98 && w25.dy === 36 && w25.vy === -600 && w25.depth === 0, w25);
t.check('Lv25 wings: 107x126 texture, own ~53x63 hitbox', w25.tex?.[0] === 107 && w25.tex?.[1] === 126 && Math.abs(w25.bw - 53) <= 2 && Math.abs(w25.bh - 63) <= 2, w25);
// Lv22+: move speed x1.2 (horizontal 450 -> 540), kept after
const speedAt = async (lv) => {
  await t.game((s, lv) => { s.run.powerLevel = lv; s.player.setPosition(200, 650); return 1; }, lv);
  await t.page.keyboard.down('ArrowRight');
  await t.sleep(120);
  const vx = await t.game((s) => Math.round(s.player.body.velocity.x));
  await t.page.keyboard.up('ArrowRight');
  return vx;
};
const v21 = await speedAt(21);
const v22 = await speedAt(22);
const v32 = await speedAt(32);
t.check('move speed x1.2 from Lv22 and kept (450 -> 540)', v21 === 450 && v22 === 540 && v32 === 540, { v21, v22, v32 });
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
// Lv21 + P: straight to Lv22 with the ult evolution (no cards): +1 stored ult, '궁극기 증강!' popup, game keeps running
await t.game((s) => {
  s.powerups.getChildren().forEach((p) => p.active && p.disableBody(true, true));
  s.run.powerLevel = 21; s.run.ultCharges = 0; s.player.setPosition(240, 700);
  const orig = Math.random; Math.random = () => 0.1; s.dropPowerup(240, 670); Math.random = orig;
  return 1;
});
await t.sleep(400);
const evo0 = await t.game((s) => ({ lv: s.run.powerLevel, charges: s.run.ultCharges, flash: s.hud.flashText.text, paused: s.physics.world.isPaused, ms: s.run.elapsedMs }));
await t.sleep(200);
const evoMs = await t.game((s) => s.run.elapsedMs);
t.check('Lv22: ult evolution applied at once (+1 ult, popup, no freeze)', evo0.lv === 22 && evo0.charges === 1 && evo0.flash === '궁극기 증강!' && !evo0.paused && evoMs > evo0.ms, { evo0, evoMs });
// first Lv22 on this browser: the intro card opens and freezes the game; the button closes it, stores 'seen', popup follows
const toLv22 = () => t.game((s) => {
  s.powerups.getChildren().forEach((p) => p.active && p.disableBody(true, true));
  s.run.powerLevel = 21; s.run.ultCharges = 0; s.player.setPosition(240, 700);
  const orig = Math.random; Math.random = () => 0.1; s.dropPowerup(240, 670); Math.random = orig;
  return 1;
});
await t.game((s) => { s.ultIntroSeen = false; localStorage.removeItem('skyadventure.ultIntroSeen'); return 1; });
await toLv22();
await t.sleep(400);
const in0 = await t.game((s) => ({ open: s.ultIntroOpen, shown: s.ultIntroLayer.visible, lv: s.run.powerLevel, charges: s.run.ultCharges, paused: s.physics.world.isPaused, ms: s.run.elapsedMs }));
await t.page.screenshot({ path: `${OUT}/ult-intro.png` });
await t.sleep(200);
const inFrozen = await t.game((s) => s.run.elapsedMs);
await t.page.mouse.click(360, 532); // confirm button
await t.sleep(150);
const in1 = await t.game((s) => ({ open: s.ultIntroOpen, shown: s.ultIntroLayer.visible, seen: s.ultIntroSeen, stored: localStorage.getItem('skyadventure.ultIntroSeen'), paused: s.physics.world.isPaused, flash: s.hud.flashText.text }));
t.check('first Lv22 opens the ult intro and freezes the game', in0.open && in0.shown && in0.lv === 22 && in0.charges === 1 && in0.paused && inFrozen === in0.ms, { in0, inFrozen });
t.check('confirm closes it, stores seen, resumes, popup', !in1.open && !in1.shown && in1.seen && in1.stored === '1' && !in1.paused && in1.flash === '궁극기 증강!', in1);
// Enter also closes it
await t.game((s) => { s.ultIntroSeen = false; return 1; });
await toLv22();
await t.sleep(400);
const inK0 = await t.game((s) => s.ultIntroOpen);
await t.page.keyboard.press('Enter');
await t.sleep(150);
const inK1 = await t.game((s) => ({ open: s.ultIntroOpen, paused: s.physics.world.isPaused }));
t.check('Enter closes the ult intro', inK0 && !inK1.open && !inK1.paused, { inK0, inK1 });
// seen: next time only the popup
await toLv22();
await t.sleep(400);
const inS = await t.game((s) => ({ open: s.ultIntroOpen, lv: s.run.powerLevel, flash: s.hud.flashText.text }));
t.check('after it was seen, Lv22 shows only the popup', !inS.open && inS.lv === 22 && inS.flash === '궁극기 증강!', inS);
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
