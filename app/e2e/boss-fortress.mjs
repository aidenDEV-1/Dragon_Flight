// Fortress boss: column/cross lasers, mines, homing missiles, pending lasers cancelled on death.
import { open, OUT } from './lib.mjs';
const t = await open();
await t.start();
await t.game((s) => { s.run.elapsedMs = 254500; s.run.health.invincibleUntilMs = 1e12; s.run.nextFireAtMs = 1e12; return 1; });
await t.sleep(1000);
const b = await t.game((s) => ({ kind: s.boss?.kind, max: s.boss?.health.maxHp, label: s.bossBar.label.text }));
t.check('cycle 2 boss is the fortress (525 HP)', b.kind === 'B' && b.max === 525 && b.label.startsWith('요새'), b);
await t.sleep(2800); // entering 2s + first shot delay
const p1 = await t.game((s) => ({ tel: s.hazards.telegraphs.length, beams: s.hazards.beams.length }));
t.check('P1: two column lasers telegraphed', p1.tel === 2 && p1.beams === 2, p1);
await t.sleep(800);
await t.page.screenshot({ path: `${OUT}/boss-fortress-columns.png` });
// P2
await t.game((s) => { s.onBossDamaged(s.boss.hit(s.boss.health.hp - s.boss.health.maxHp * 0.6 + 1, s.run.elapsedMs, true)); return 1; });
await t.sleep(1000);
const p2 = await t.game((s) => ({ phase: s.boss.health.phase, mines: s.hazards.mines.length, defenders: s.enemies.getChildren().filter((e) => e.active && e.getData('state').kind === 'defender').length }));
t.check('P2: 3 mines + defender summon', p2.phase === 'P2' && p2.mines >= 3 && p2.defenders >= 1, p2);
await t.page.screenshot({ path: `${OUT}/boss-fortress-p2.png` });
// FINAL
await t.game((s) => { s.onBossDamaged(s.boss.hit(s.boss.health.hp - s.boss.health.maxHp * 0.25 + 1, s.run.elapsedMs, true)); s.enemyBullets.getChildren().forEach((x) => x.active && x.disableBody(true, true)); return 1; });
await t.sleep(900);
const fin = await t.game((s) => {
  const missiles = s.enemyBullets.getChildren().filter((x) => x.active && x.texture.key === 'bullet-enemy-missile');
  return { phase: s.boss.health.phase, tel: s.hazards.telegraphs.length, missiles: missiles.length, homing: missiles.every((m) => m.getData('homing')) };
});
t.check('FINAL: cross lasers + homing missile', fin.phase === 'FINAL' && fin.tel >= 2 && fin.missiles >= 1 && fin.homing, fin);
await t.page.screenshot({ path: `${OUT}/boss-fortress-final.png` });
// missile follows the player
const m0 = await t.game((s) => { const m = s.enemyBullets.getChildren().find((x) => x.active && x.texture.key === 'bullet-enemy-missile'); s.player.setPosition(60, 650); return { vx: m.body.velocity.x }; });
await t.sleep(700);
const m1 = await t.game((s) => { const m = s.enemyBullets.getChildren().find((x) => x.active && x.texture.key === 'bullet-enemy-missile'); return m ? { vx: m.body.velocity.x } : null; });
t.check('missile steers toward the player', m1 && m1.vx < m0.vx, { m0, m1 });
// pooled normal bullets have no homing
const normals = await t.game((s) => s.enemyBullets.getChildren().filter((x) => x.active && x.texture.key === 'bullet-enemy').every((x) => x.getData('homing') === null));
t.check('normal bullets never inherit homing', normals);
// kill during telegraph → pending lasers cancelled
await t.sleep(1500);
await t.game((s) => { s.boss.timers.cross = 0; return 1; });
await t.sleep(80);
const pend = await t.game((s) => ({ tel: s.hazards.telegraphs.length, beams: s.hazards.beams.length }));
await t.game((s) => { s.onBossDamaged(s.boss.hit(99999, s.run.elapsedMs, true)); return 1; });
await t.sleep(80);
const cancel = await t.game((s) => ({ boss: s.boss, tel: s.hazards.telegraphs.length, pendingBeams: s.hazards.beams.filter((b) => b.fromMs > s.run.elapsedMs).length, firing: s.hazards.beams.length }));
t.check('boss death cancels pending telegraphs/beams', pend.tel >= 2 && cancel.boss === null && cancel.tel === 0 && cancel.pendingBeams === 0, { pend, cancel });
// cycle 3 boss A, 700 HP, faster
await t.game((s) => { s.run.elapsedMs = 434500; return 1; });
await t.sleep(800);
const c3 = await t.game((s) => ({ kind: s.boss?.kind, max: s.boss?.health.maxHp, cycle: s.boss?.cycle }));
t.check('cycle 3: gunship returns with 700 HP', c3.kind === 'A' && c3.max === 700 && c3.cycle === 2, c3);
const fps = [];
for (let i = 0; i < 5; i++) { await t.sleep(1000); fps.push(await t.page.evaluate(() => Math.round(window.__SKY_GAME__.loop.actualFps))); }
t.check('fps', Math.min(...fps) >= 55, fps.join(','));
await t.finish();
