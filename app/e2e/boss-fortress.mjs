// Fortress boss: column/cross lasers, eye laser sweep, mines, homing missiles, pending lasers cancelled on death, sniper drones.
import { open, OUT } from './lib.mjs';
const t = await open();
await t.start();
// natural spawns off: all snipers are lasers now, and stray beams/snipers would pollute the boss-pattern counts
await t.game((s) => { s.run.elapsedMs = 254500; s.run.spawnAccumulatorMs = -1e12; s.run.health.invincibleUntilMs = 1e12; s.run.nextFireAtMs = 1e12; return 1; });
await t.sleep(1000);
const b = await t.game((s) => ({ kind: s.boss?.kind, max: s.boss?.health.maxHp, label: s.bossBar.label.text }));
t.check('cycle 2 boss is the fortress (525 HP)', b.kind === 'B' && b.max === 525 && b.label.startsWith('요새'), b);
await t.sleep(2800); // entering 2s + first shot delay
const p1 = await t.game((s) => ({ tel: s.hazards.telegraphs.length, beams: s.hazards.beams.length }));
t.check('P1: two column lasers telegraphed', p1.tel === 2 && p1.beams === 2, p1);
await t.game((s) => { s.boss.timers.eye = 1e12; return 1; }); // eye laser off until its own check below
// drones: two beside the fortress at the start, magenta straight shots without telegraphs
const drones = () => t.game((s) => s.enemies.getChildren().filter((e) => e.active && e.getData('state').kind === 'drone').map((e) => ({ slot: e.getData('state').drone.slot, dx: Math.round(e.x - s.boss.sprite.x) })));
const d0 = await drones();
t.check('fortress: two drones beside the boss', d0.length === 2 && d0.some((d) => d.dx < 0) && d0.some((d) => d.dx > 0), d0);
let ds = [];
for (let i = 0; i < 30 && ds.length === 0; i++) {
  ds = await t.game((s) => s.enemyBullets.getChildren().filter((b) => b.active && b.texture.key === 'bullet-enemy-drone').map((b) => ({ v: Math.round(Math.hypot(b.body.velocity.x, b.body.velocity.y)), homing: b.getData('homing') })));
  if (ds.length === 0) await t.sleep(100);
}
t.check('drones fire single magenta shots, straight', ds.length >= 1 && ds.every((b) => Math.abs(b.v - 330) <= 2 && b.homing === null), ds);
await t.game((s) => { s.boss.nextDroneAtMs = s.run.elapsedMs; return 1; });
await t.sleep(100);
const d1 = await drones();
t.check('fortress adds a drone when its 8s timer is due', d1.length === 3, d1);
for (let i = 0; i < 5; i++) { await t.game((s) => { s.boss.nextDroneAtMs = s.run.elapsedMs; return 1; }); await t.sleep(60); }
const d2 = await drones();
const kill = await t.game((s) => { const k0 = s.run.kills; const e = s.enemies.getChildren().find((x) => x.active && x.getData('state').kind === 'drone'); s.killEnemy(e); return { k0, k1: s.run.kills }; });
const d3 = await drones();
t.check('drones cap at 6 and can be killed', d2.length === 6 && kill.k1 === kill.k0 + 1 && d3.length === 5, { n2: d2.length, kill, n3: d3.length });
await t.page.screenshot({ path: `${OUT}/boss-fortress-drones.png` });
await t.sleep(800);
await t.page.screenshot({ path: `${OUT}/boss-fortress-columns.png` });
// eye laser: telegraph both sweep ends, then a thick beam sweeps from the player's side; no snipers / drones meanwhile
await t.sleep(1200); // let pending column beams finish
await t.game((s) => {
  s.player.setPosition(200, 650); // left half → sweep starts at the left edge
  s.enemies.getChildren().forEach((e) => e.active && e.getData('state').kind === 'sniper' && e.disableBody(true, true));
  s.boss.timers.eye = s.run.elapsedMs;
  return 1;
});
await t.sleep(100);
const eyeTel = await t.game((s) => {
  const busy = s.boss.eyeLaserBusy(s.run.elapsedMs);
  const drones0 = s.enemies.getChildren().filter((e) => e.active && e.getData('state').kind === 'drone').length;
  s.boss.nextDroneAtMs = s.run.elapsedMs; // due, but must wait
  let snipers = 0;
  for (let i = 0; i < 60; i++) {
    const before = s.enemies.getChildren().filter((e) => e.active && e.getData('state').kind === 'sniper').length;
    s.spawnByKind({ cycle: 1, inCycleMs: 100000 }, { bossAlive: true });
    snipers += s.enemies.getChildren().filter((e) => e.active && e.getData('state').kind === 'sniper').length - before;
  }
  s.enemies.getChildren().forEach((e) => e.active && !['drone'].includes(e.getData('state').kind) && e.disableBody(true, true));
  s.hazards.mines.length = 0;
  return { busy, fromLeft: s.boss.eyeFromLeft, tel: s.hazards.telegraphs.length, drones0, snipers };
});
await t.sleep(100);
const eyeDrones = await t.game((s) => s.enemies.getChildren().filter((e) => e.active && e.getData('state').kind === 'drone').length);
await t.sleep(1300); // telegraph 1s → sweeping
const sweep = async () => t.game((s) => { const b = s.hazards.beams.find((x) => x.halfWidth === 26 && s.run.elapsedMs >= x.fromMs); return b ? { x2: Math.round(b.seg.x2), y1: Math.round(b.seg.y1), bossY: Math.round(s.boss.sprite.y) } : null; });
const sw1 = await sweep();
await t.page.screenshot({ path: `${OUT}/boss-fortress-eye.png` });
await t.sleep(800);
const sw2 = await sweep();
t.check('eye laser: telegraphs both ends, starts on the player side (left) and sweeps right from the eye',
  eyeTel.busy && eyeTel.fromLeft && eyeTel.tel >= 2 && sw1 && sw2 && sw2.x2 > sw1.x2 + 80 && sw1.y1 === sw1.bossY, { eyeTel, sw1, sw2 });
t.check('eye laser: no snipers or new drones while it runs', eyeTel.snipers === 0 && eyeDrones === eyeTel.drones0, { eyeTel, eyeDrones });
await t.sleep(1600); // sweep over
const eyeAfter = await t.game((s) => ({ busy: s.boss.eyeLaserBusy(s.run.elapsedMs), drones: s.enemies.getChildren().filter((e) => e.active && e.getData('state').kind === 'drone').length }));
t.check('eye laser ends, then the waiting drone arrives', !eyeAfter.busy && eyeAfter.drones === Math.min(6, eyeTel.drones0 + 1), { eyeAfter, drones0: eyeTel.drones0 });
await t.game((s) => { s.boss.timers.eye = 1e12; return 1; });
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
  return { phase: s.boss.health.phase, tel: s.hazards.telegraphs.length, missiles: missiles.length, homing: missiles.every((m) => m.getData('homing')), snipers: s.enemies.getChildren().filter((e) => e.active && e.getData('state').kind === 'sniper').length };
});
t.check('FINAL: cross lasers + homing missile, no sniper summons', fin.phase === 'FINAL' && fin.tel >= 2 && fin.missiles >= 1 && fin.homing && fin.snipers === 0, fin);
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
const cancel = await t.game((s) => ({ boss: s.boss, tel: s.hazards.telegraphs.length, pendingBeams: s.hazards.beams.filter((b) => b.fromMs > s.run.elapsedMs).length, firing: s.hazards.beams.length, drones: s.enemies.getChildren().filter((e) => e.active && e.getData('state').kind === 'drone').length }));
t.check('boss death cancels pending telegraphs/beams and removes drones', pend.tel >= 2 && cancel.boss === null && cancel.tel === 0 && cancel.pendingBeams === 0 && cancel.drones === 0, { pend, cancel });
// cycle 3 boss A, 700 HP, faster: comes 40s after the fortress kill
await t.game((s) => { s.run.elapsedMs = s.run.lastBossKillAtMs + 39500; return 1; });
await t.sleep(1000);
const c3 = await t.game((s) => ({ kind: s.boss?.kind, max: s.boss?.health.maxHp, cycle: s.boss?.cycle }));
t.check('cycle 3: gunship returns with 700 HP', c3.kind === 'A' && c3.max === 700 && c3.cycle === 2, c3);
const fps = [];
for (let i = 0; i < 5; i++) { await t.sleep(1000); fps.push(await t.page.evaluate(() => Math.round(window.__SKY_GAME__.loop.actualFps))); }
t.check('fps', Math.min(...fps) >= 55, fps.join(','));
await t.finish();
