// Boss pacing: the first boss at 75s, every later boss 40s after the previous kill; after-kill pressure schedule.
import { open, OUT, setTime } from './lib.mjs';

const t = await open();
await t.start();
await t.game((s) => { s.run.health.invincibleUntilMs = 1e12; s.run.nextFireAtMs = 1e12; return 1; });
const kill = () => t.game((s) => { const now = s.run.elapsedMs; s.onBossDamaged(s.boss.hit(99999, now, true)); return now; });
const resetKills = () => t.game((s) => { s.run.bossesDefeated = 0; s.run.lastBossKillAtMs = -Infinity; return 1; });

// on-time kill: the next cycle starts at its 35s mark
await setTime(t, 74500, 74000);
await t.sleep(600);
const killAt = await kill();
await t.sleep(100);
const onTime = await t.game((s) => ({ clock: s.cycleClock, inCycle: s.prevCycleTime.inCycleMs, p: s.diff.pressure }));
t.check('kill restarts the cycle at its 35s mark', onTime.clock.cycle === 1 && Math.abs(onTime.clock.startMs - (killAt - 35000)) < 1 && onTime.inCycle >= 35000 && onTime.inCycle < 36000, { killAt, ...onTime });
t.check('after a kill: 2s breather at pressure 1.0', Math.abs(onTime.p - 1.0) < 0.01, onTime);
// 21s after the kill: 4.05 (shift the kill time instead of waiting)
await t.game((s) => { s.run.lastBossKillAtMs = s.run.elapsedMs - 21000; return 1; });
await t.sleep(100);
const p5 = await t.game((s) => s.diff.pressure);
await t.game((s, k) => { s.run.lastBossKillAtMs = k; return 1; }, killAt);
t.check('21s after the kill: pressure 4.05 (3.8 → 4.3 ramp)', Math.abs(p5 - 4.05) < 0.02, p5);
// the second boss (fortress) comes 40s after the kill
await t.game((s, k) => { s.run.elapsedMs = k + 39500; return 1; }, killAt);
let spawnAt = null;
for (let i = 0; i < 40 && spawnAt === null; i++) {
  spawnAt = await t.game((s) => (s.boss ? s.run.elapsedMs : null));
  if (spawnAt === null) await t.sleep(50);
}
const second = await t.game((s) => ({ kind: s.boss?.kind, cycle: s.boss?.cycle }));
t.check('2nd boss (fortress) comes 40s after the 1st kill', second.kind === 'B' && second.cycle === 1 && spawnAt - killAt >= 39000 && spawnAt - killAt <= 41500, { ...second, gap: spawnAt - killAt });
await t.sleep(300);
const pFight = await t.game((s) => s.diff.pressure);
t.check('2nd boss fight pressure holds at 4.0', Math.abs(pFight - 4.0) < 0.01, pFight);
await kill();
await t.sleep(100);
await resetKills();

// late kill: boss of cycle 0 survives past 180s
await setTime(t, 74500, 74000);
await t.sleep(600);
await t.game((s) => { s.run.elapsedMs = 200000; return 1; });
await t.sleep(300);
const held = await t.game((s) => ({ clock: s.cycleClock, ct: s.prevCycleTime, p: s.diff.pressure, boss: s.boss?.kind }));
t.check('first boss alive past 180s: clock holds, pressure stays at the 2.4 cap, same boss', held.clock.cycle === 0 && held.ct.inCycleMs === 180000 && Math.abs(held.p - 2.4) < 0.01 && held.boss === 'A', held);
await t.page.screenshot({ path: `${OUT}/boss-cycle-held.png` });

const deathAt = await kill();
await t.sleep(100);
const restarted = await t.game((s) => ({ clock: s.cycleClock, ct: s.prevCycleTime, p: s.diff.pressure, boss: s.boss }));
t.check('late kill starts cycle 1 at its 35s mark, breather 1.0', restarted.clock.cycle === 1 && Math.abs(restarted.clock.startMs - (deathAt - 35000)) < 1 && restarted.ct.inCycleMs >= 35000 && restarted.ct.inCycleMs < 35500 && Math.abs(restarted.p - 1.0) < 0.01 && restarted.boss === null, { deathAt, ...restarted });

// next boss (fortress) comes 40s after the kill, not at the old 255s mark
await t.game((s, d) => { s.run.elapsedMs = d + 39500; return 1; }, deathAt);
await t.sleep(900);
const next = await t.game((s) => ({ kind: s.boss?.kind, cycle: s.boss?.cycle, inCycle: s.prevCycleTime.inCycleMs }));
t.check('cycle-1 fortress spawns 40s after the late kill', next.kind === 'B' && next.cycle === 1 && next.inCycle >= 75000, next);
await t.finish();
