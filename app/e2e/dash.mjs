// Shift dash: 180px sideways (120px vertical) over 0.1s, 0.1s invincibility, 3s cooldown, no-input = no dash, edge bump, HUD bar.
import { open, OUT } from './lib.mjs';
const t = await open();
await t.start();
// isolate: no spawns, no bonus drops, no auto fire; no long invincibility so the dash's own one is visible
const isolate = () => t.game((s) => {
  s.enemies.getChildren().forEach((e) => e.active && e.disableBody(true, true));
  s.enemyBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true));
  s.run.spawnAccumulatorMs = -1e12; s.run.nextFireAtMs = 1e12;
  if ('nextBonusAtMs' in s.run) s.run.nextBonusAtMs = Infinity;
  s.run.health = { ...s.run.health, invincibleUntilMs: 0 };
  return 1;
});
await isolate();

// 1. right + Shift → fast slide and 0.1s invincibility
await t.game((s) => { s.player.setPosition(150, 600); return 1; });
await t.page.keyboard.down('ArrowRight');
await t.sleep(30);
const x0 = await t.game((s) => s.player.x);
await t.page.keyboard.press('Shift');
const inv = await t.game((s) => ({ inv: s.run.health.invincibleUntilMs - s.run.elapsedMs, dashing: s.run.dash.activeUntilMs > s.run.elapsedMs }));
await t.sleep(150);
await t.page.keyboard.up('ArrowRight');
const x1 = await t.game((s) => s.player.x);
await t.page.screenshot({ path: `${OUT}/dash-trail.png` });
t.check('dash slides ~180px sideways with ~0.1s invincibility', x1 - x0 >= 165 && x1 - x0 <= 275 && inv.inv > 0 && inv.inv <= 100.001 && inv.dashing, { moved: Math.round(x1 - x0), ...inv });

// 2. HUD bar empties right after the dash
const bar0 = await t.game((s) => s.hud.lastDashStep);
t.check('HUD dash bar empty after use', bar0 <= 2, bar0);

// 3. cooldown: second dash is ignored
await t.game((s) => { s.player.setPosition(150, 600); return 1; });
await t.page.keyboard.down('ArrowRight');
await t.sleep(30);
const cd0 = await t.game((s) => ({ x: s.player.x, ms: s.run.elapsedMs, readyAt: s.run.dash.readyAtMs }));
await t.page.keyboard.press('Shift');
await t.sleep(150);
await t.page.keyboard.up('ArrowRight');
const cd1 = await t.game((s) => ({ x: s.player.x, ms: s.run.elapsedMs, readyAt: s.run.dash.readyAtMs, dashing: s.run.dash.activeUntilMs > s.run.elapsedMs }));
// judged on game time: normal move is 450px/s, so a slow frame under load may move more than a fixed pixel limit
const normalMax = (450 * (cd1.ms - cd0.ms)) / 1000 + 15;
t.check('no dash during cooldown (normal move only)', cd1.readyAt === cd0.readyAt && !cd1.dashing && cd1.x - cd0.x <= normalMax,
  { moved: Math.round(cd1.x - cd0.x), normalMax: Math.round(normalMax), readyAt: [cd0.readyAt, cd1.readyAt] });

// 4. no direction → nothing, cooldown not spent
await t.sleep(3000);
const ready0 = await t.game((s) => ({ readyAt: s.run.dash.readyAtMs, step: s.hud.lastDashStep }));
await t.page.keyboard.press('Shift');
await t.sleep(60);
const ready1 = await t.game((s) => s.run.dash.readyAtMs);
t.check('HUD dash bar full when ready', ready0.step === 20, ready0);
t.check('Shift without direction does nothing', ready1 === ready0.readyAt, { ready0, ready1 });

// 5. edge bump: dash into the right wall
await t.game((s) => { s.player.setPosition(700, 600); return 1; });
await t.page.keyboard.down('ArrowRight');
await t.page.keyboard.press('Shift');
await t.sleep(150);
await t.page.keyboard.up('ArrowRight');
const bump = await t.game((s) => ({ bumped: s.run.dash.bumped, x: Math.round(s.player.x), sx: s.player.scaleX, sy: s.player.scaleY }));
await t.page.screenshot({ path: `${OUT}/dash-bump.png` });
t.check('edge bump stops at the wall, ship size unchanged', bump.bumped && bump.x <= 720 && Math.abs(bump.sx - 0.7) < 1e-6 && Math.abs(bump.sy - 0.7) < 1e-6, bump);
// Space is the ultimate now, never the dash
await t.sleep(3100); // cooldown from the edge-bump dash
await t.game((s) => { s.player.setPosition(150, 600); return 1; });
await t.page.keyboard.down('ArrowRight');
await t.sleep(30);
const s0 = await t.game((s) => ({ x: s.player.x, readyAt: s.run.dash.readyAtMs }));
await t.page.keyboard.press('Space');
await t.sleep(150);
await t.page.keyboard.up('ArrowRight');
const s1 = await t.game((s) => ({ x: s.player.x, readyAt: s.run.dash.readyAtMs }));
t.check('Space no longer dashes', s1.readyAt === s0.readyAt && s1.x - s0.x < 90, { s0, s1 });
// holding Shift dashes once (key-repeat does not re-dash after the cooldown)
await t.sleep(3100);
await t.game((s) => { s.player.setPosition(150, 600); return 1; });
await t.page.keyboard.down('ArrowRight');
await t.page.keyboard.down('Shift');
await t.sleep(50);
const h0 = await t.game((s) => s.run.dash.readyAtMs);
await t.page.keyboard.down('Shift'); // repeat=true while held
await t.sleep(3200); // past the cooldown, still held
await t.page.keyboard.down('Shift'); // another repeat
await t.sleep(50);
const h1 = await t.game((s) => s.run.dash.readyAtMs);
await t.page.keyboard.up('Shift');
await t.page.keyboard.up('ArrowRight');
t.check('held Shift dashes once', h1 === h0, { h0, h1 });
await t.finish();
