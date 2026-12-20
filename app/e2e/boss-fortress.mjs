// Fortress boss: column/cross lasers, eye laser sweep, mines, pending lasers cancelled on death, wifi-wave drones.
import { open, OUT, setTime } from './lib.mjs';
const t = await open();
await t.start();
// natural spawns off: all snipers are lasers now, and stray beams/snipers would pollute the boss-pattern counts
await t.game((s) => { s.run.spawnAccumulatorMs = -1e12; s.run.health.invincibleUntilMs = 1e12; s.run.nextFireAtMs = 1e12; return 1; });
await setTime(t, 434500, 434000); // the fortress is the 3rd boss: cycle 2, boss at 360000 + 75000
await t.sleep(1000);
const b = await t.game((s) => ({ kind: s.boss?.kind, max: s.boss?.health.maxHp, label: s.bossBar.label.text }));
t.check('cycle 3 boss is the fortress (600 HP)', b.kind === 'B' && b.max === 600 && b.label.startsWith('요새'), b);
const artB = await t.game((s) => ({ key: s.boss.sprite.texture.key, w: Math.round(s.boss.sprite.displayWidth), mouth: Math.round(s.boss.mouthOffsetY) }));
t.check('fortress art: 200px dragon (or the drawn fortress without the file)',
  (artB.key === 'boss-dragon' && artB.w === 200 && artB.mouth === 58) || (artB.key === 'boss-b' && artB.w === 182 && artB.mouth === 0), artB);
await t.sleep(2800); // entering 2s + first shot delay
const p1 = await t.game((s) => ({ tel: s.hazards.telegraphs.length, beams: s.hazards.beams.length }));
t.check('P1: two column lasers telegraphed', p1.tel === 2 && p1.beams === 2, p1);
await t.game((s) => { s.boss.timers.eye = 1e12; return 1; }); // eye laser off until its own check below
// drones: two beside the fortress at the start
const drones = () => t.game((s) => s.enemies.getChildren().filter((e) => e.active && e.getData('state').kind === 'drone').map((e) => ({ slot: e.getData('state').drone.slot, dx: Math.round(e.x - s.boss.sprite.x) })));
const d0 = await drones();
t.check('fortress: two drones beside the boss', d0.length === 2 && d0.some((d) => d.dx < 0) && d0.some((d) => d.dx > 0), d0);
// drones: glow, then wifi arcs straight down from the drone; a ship right below is hit
await t.game((s) => {
  const d = s.enemies.getChildren().find((e) => e.active && e.getData('state').kind === 'drone');
  s.player.setPosition(d.x, Math.min(700, d.y + 160));
  d.getData('state').nextFireAtMs = s.run.elapsedMs; // fire now
  return 1;
});
await t.sleep(250);
const w0 = await t.game((s) => s.hazards.waves.map((w) => ({ started: s.run.elapsedMs >= w.startMs, glow: w.glowFromMs !== null, angle: Math.round(w.angle * 100) / 100 })));
await t.sleep(1300);
const w1 = await t.game((s) => ({ hit: s.hazards.waves.some((w) => w.hit), launched: s.hazards.waves.filter((w) => s.run.elapsedMs >= w.startMs).length, bullets: s.enemyBullets.countActive(true) }));
t.check('drones charge, then send 3 wifi arcs straight down that hit a ship below',
  w0.length >= 3 && w0.some((w) => w.glow) && w0.every((w) => w.angle === 1.57) && w0.filter((w) => !w.started).length >= 3
  && w1.hit && w1.bullets === 0, { w0, w1 });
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
const sweep = async () => t.game((s) => { const b = s.hazards.beams.find((x) => x.halfWidth === 26 && s.run.elapsedMs >= x.fromMs); return b ? { x2: Math.round(b.seg.x2), y1: Math.round(b.seg.y1), bossY: Math.round(s.boss.sprite.y), mouth: s.boss.mouthOffsetY } : null; });
const sw1 = await sweep();
await t.page.screenshot({ path: `${OUT}/boss-fortress-eye.png` });
await t.sleep(800);
const sw2 = await sweep();
t.check('eye laser: telegraphs both ends, starts on the player side (left) and sweeps right from the eye',
  eyeTel.busy && eyeTel.fromLeft && eyeTel.tel >= 2 && sw1 && sw2 && sw2.x2 > sw1.x2 + 80 && Math.abs(sw1.y1 - (sw1.bossY + sw1.mouth)) <= 1, { eyeTel, sw1, sw2 });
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
  return { phase: s.boss.health.phase, tel: s.hazards.telegraphs.length, missileTimer: 'missile' in s.boss.timers, snipers: s.enemies.getChildren().filter((e) => e.active && e.getData('state').kind === 'sniper').length };
});
t.check('FINAL: cross lasers, no missiles, no sniper summons', fin.phase === 'FINAL' && fin.tel >= 2 && !fin.missileTimer && fin.snipers === 0, fin);
await t.page.screenshot({ path: `${OUT}/boss-fortress-final.png` });
// kill during telegraph → pending lasers cancelled
await t.sleep(1500);
await t.game((s) => { s.boss.timers.cross = 0; return 1; });
await t.sleep(80);
const pend = await t.game((s) => ({ tel: s.hazards.telegraphs.length, beams: s.hazards.beams.length }));
await t.game((s) => { s.onBossDamaged(s.boss.hit(99999, s.run.elapsedMs, true)); return 1; });
await t.sleep(80);
const cancel = await t.game((s) => ({ boss: s.boss, tel: s.hazards.telegraphs.length, pendingBeams: s.hazards.beams.filter((b) => b.fromMs > s.run.elapsedMs).length, firing: s.hazards.beams.length, drones: s.enemies.getChildren().filter((e) => e.active && e.getData('state').kind === 'drone').length }));
t.check('boss death cancels pending telegraphs/beams and removes drones', pend.tel >= 2 && cancel.boss === null && cancel.tel === 0 && cancel.pendingBeams === 0 && cancel.drones === 0, { pend, cancel });
// cycle 4 boss A, 875 HP, faster: comes 40s after the fortress kill
await t.game((s) => { s.run.elapsedMs = s.run.lastBossKillAtMs + 39500; return 1; });
await t.sleep(1000);
const c3 = await t.game((s) => ({ kind: s.boss?.kind, max: s.boss?.health.maxHp, cycle: s.boss?.cycle }));
t.check('cycle 4: gunship returns with 875 HP', c3.kind === 'A' && c3.max === 875 && c3.cycle === 3, c3);
const fps = [];
for (let i = 0; i < 5; i++) { await t.sleep(1000); fps.push(await t.page.evaluate(() => Math.round(window.__SKY_GAME__.loop.actualFps))); }
t.check('fps', Math.min(...fps) >= 55, fps.join(','));
await t.finish();
