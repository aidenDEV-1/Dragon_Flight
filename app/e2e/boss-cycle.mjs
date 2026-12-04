// Late boss: the cycle clock holds at the cycle end while the boss lives, and the next cycle starts when it dies.
import { open, OUT, setTime } from './lib.mjs';

const t = await open();
await t.start();
await t.game((s) => { s.run.health.invincibleUntilMs = 1e12; s.run.nextFireAtMs = 1e12; return 1; });

// on-time kill keeps the plain 180s rhythm
await setTime(t, 74500, 74000);
await t.sleep(600);
await t.game((s) => { s.onBossDamaged(s.boss.hit(99999, s.run.elapsedMs, true)); return 1; });
await t.sleep(100);
const onTime = await t.game((s) => s.cycleClock);
t.check('on-time kill keeps the cycle clock', onTime.cycle === 0 && onTime.startMs === 0, onTime);

// late kill: boss of cycle 0 survives past 180s
await setTime(t, 74500, 74000);
await t.sleep(600);
await t.game((s) => { s.run.elapsedMs = 200000; return 1; });
await t.sleep(300);
const held = await t.game((s) => ({ clock: s.cycleClock, ct: s.prevCycleTime, p: s.diff.pressure, boss: s.boss?.kind }));
t.check('first boss alive past 180s: clock holds, pressure stays at the 2.4 cap, same boss', held.clock.cycle === 0 && held.ct.inCycleMs === 180000 && Math.abs(held.p - 2.4) < 0.01 && held.boss === 'A', held);
await t.page.screenshot({ path: `${OUT}/boss-cycle-held.png` });

const deathAt = await t.game((s) => { const now = s.run.elapsedMs; s.onBossDamaged(s.boss.hit(99999, now, true)); return now; });
await t.sleep(100);
const restarted = await t.game((s) => ({ clock: s.cycleClock, ct: s.prevCycleTime, p: s.diff.pressure, boss: s.boss }));
t.check('late kill starts cycle 1 at the death time', restarted.clock.cycle === 1 && Math.abs(restarted.clock.startMs - deathAt) < 1 && restarted.ct.inCycleMs < 500 && Math.abs(restarted.p - 3.8) < 0.05 && restarted.boss === null, { deathAt, ...restarted });

// next boss (fortress) comes 75s after the restart, not at the old 255s mark
await t.game((s, d) => { s.run.elapsedMs = d + 74500; return 1; }, deathAt);
await t.sleep(900);
const next = await t.game((s) => ({ kind: s.boss?.kind, cycle: s.boss?.cycle, inCycle: s.prevCycleTime.inCycleMs }));
t.check('cycle-1 fortress spawns 75s after the restart', next.kind === 'B' && next.cycle === 1 && next.inCycle >= 75000, next);
await t.finish();
