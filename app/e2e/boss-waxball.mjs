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
await t.sleep(2200); // entering
// wax chips, no blood: stand under it and shoot
await t.game((s) => { s.player.setPosition(s.boss.sprite.x, 650); s.run.nextFireAtMs = 0; return 1; });
await t.sleep(900); // the shots need ~0.7s to reach it from y 650
const hit = await t.game((s) => ({ chips: s.waxChips.getAliveParticleCount(), blood: s.blood.getAliveParticleCount(), squish: s.run.elapsedMs - s.boss.squishAtMs, hp: s.boss.health.hp, max: s.boss.health.maxHp }));
await t.page.screenshot({ path: `${OUT}/waxball-hit.png` });
t.check('hits throw short wax chips (no blood) and squeeze the ball', hit.chips > 0 && hit.blood === 0 && hit.squish < 400 && hit.hp < hit.max, hit);
await t.game((s) => { s.run.nextFireAtMs = 1e12; s.playerBullets.getChildren().forEach((x) => x.active && x.disableBody(true, true)); return 1; });
await t.sleep(400);
const life = await t.game((s) => s.waxChips.getAliveParticleCount());
t.check('the chips are gone within 0.4s', life === 0, life);
// half hp: stage 3 shows, the ball is flatter
await t.game((s) => { s.damageBoss(s.boss.health.hp - s.boss.health.maxHp * 0.5, s.run.elapsedMs, true); return 1; });
await t.sleep(80);
const half = await t.game((s) => { const [lo] = s.boss.waxImages; return { lo: lo.texture.key, sx: lo.scaleX, sy: lo.scaleY, burst: s.waxBurst.getAliveParticleCount() }; });
await t.page.screenshot({ path: `${OUT}/waxball-half.png` });
t.check('50% hp: stage 3 image, flatter, a round chip burst', (half.lo === 'boss-waxball-3' || half.lo === 'boss-w') && half.sy < half.sx && half.burst > 0, half);
// death: crushed flat, then the pop
const coins0 = await t.game((s) => s.coins.countActive(true));
await t.game((s) => { s.onBossDamaged(s.boss.hit(99999, s.run.elapsedMs, true)); return 1; });
await t.sleep(300);
const crush = await t.game((s) => { const img = s.children.list.find((o) => o.getData && o.getData('waxPop')); return { boss: s.boss, img: !!img, ratio: img ? img.scaleX / img.scaleY : 0, coins: s.coins.countActive(true) }; });
await t.page.screenshot({ path: `${OUT}/waxball-crush.png` });
t.check('death: crushed flat first (no coins yet)', crush.boss === null && crush.img && crush.ratio > 1.5 && crush.coins === coins0, { coins0, crush });
await t.sleep(300);
const pop = await t.game((s) => ({ img: s.children.list.some((o) => o.getData && o.getData('waxPop')), pieces: s.children.list.filter((o) => o.getData && o.getData('bossPiece')).length, burst: s.waxBurst.getAliveParticleCount(), coins: s.coins.countActive(true) }));
await t.page.screenshot({ path: `${OUT}/waxball-pop.png` });
t.check('then it pops: no crushed image, 4 shell pieces, a wax burst, coins drop', !pop.img && pop.pieces === 4 && pop.burst >= 40 && pop.coins > coins0, pop);
await t.finish();
