// Crescent look (Lv9-21 texture keys + glow-padded texture with a 14x11 hitbox); T02 muzzle flash, T03 hit sparks append below.
import { open, OUT } from './lib.mjs';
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
for (const [lv, key] of [[9, 'bullet-crescent'], [14, 'bullet-crescent-ember'], [15, 'bullet-crescent-blaze'], [16, 'bullet-crescent-inferno'], [21, 'bullet-crescent-inferno']]) {
  await fireAt(lv);
  await t.sleep(40);
  const st = await t.game((s) => {
    const b = s.playerBullets.getChildren().find((x) => x.active && !x.getData('homing'));
    return { key: b.texture.key, w: b.width, h: b.height, bw: b.body.width, bh: b.body.height, ox: b.body.offset.x, oy: b.body.offset.y };
  });
  t.check(`Lv${lv} crescent texture + 14x11 hitbox`, st.key === key && st.w === 24 && st.h === 21 && st.bw === 14 && st.bh === 11 && st.ox === 5 && st.oy === 5, st);
  if (lv === 9 || lv === 16) { await t.sleep(200); await t.page.screenshot({ path: `${OUT}/effects-crescent-lv${lv}.png` }); }
}
// a bolt fired after a crescent must not keep the crescent's offset (pooled sprite)
await fireAt(5);
await t.sleep(40);
const bolt = await t.game((s) => { const b = s.playerBullets.getChildren().find((x) => x.active && !x.getData('homing')); return { bw: b.body.width, bh: b.body.height, ox: b.body.offset.x, oy: b.body.offset.y }; });
t.check('bolt hitbox reset after crescents', bolt.bw === 4 && bolt.bh === 14 && bolt.ox === 0 && bolt.oy === 0, bolt);
await t.finish();
