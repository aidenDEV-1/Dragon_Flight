import { describe, expect, it } from 'vitest';
import {
  advanceCycleClock,
  beforeSecondBoss,
  createCycleClock,
  CURVE_POINTS,
  cycleTimeOf,
  restartCycleAfterBoss,
  bossFightPressure,
  postBossPressure,
  curvePressure,
  EnemyKind,
  FIRST_BOSS_CAP_PRESSURE,
  firstBossPressure,
  bossSpawnMarkMs,
  getPressure,
  kindWeights,
  paramsFromPressure,
  PARAM_LIMITS,
  SPAWN_WIDTH_SCALE,
  pickKind,
  toCycleTime,
  unlockedKinds,
} from '../../src/logic/difficulty';

const noBoss = { bossAlive: false };
const boss = { bossAlive: true };

describe('curvePressure', () => {
  it('hits every graph point exactly', () => {
    for (const [s, p] of CURVE_POINTS) expect(curvePressure(s)).toBeCloseTo(p, 9);
  });

  it.each([
    [15, 0.7],
    [67.5, 1.3],
    [82.5, 1.5],
    [127.5, 2.2],
    [165, 3.4],
    [-10, 0.4],
    [999, 3.8],
  ])('curvePressure(%d) = %d', (s, p) => {
    expect(curvePressure(s)).toBeCloseTo(p, 6);
  });
});

describe('toCycleTime', () => {
  it('splits elapsed time into cycles', () => {
    expect(toCycleTime(0)).toEqual({ cycle: 0, inCycleMs: 0 });
    expect(toCycleTime(179_999)).toEqual({ cycle: 0, inCycleMs: 179_999 });
    expect(toCycleTime(180_000)).toEqual({ cycle: 1, inCycleMs: 0 });
    expect(toCycleTime(-5)).toEqual({ cycle: 0, inCycleMs: 0 });
  });
});

describe('getPressure', () => {
  it('follows the curve without a boss', () => {
    expect(getPressure(toCycleTime(30_000), noBoss)).toBeCloseTo(1.0, 6);
    expect(getPressure(toCycleTime(100_000), noBoss)).toBeCloseTo(2.2, 6);
  });

  it('ramps the first boss fight from 1.0 at 55s to 2.4 by 110s, then holds until the boss dies', () => {
    expect(bossSpawnMarkMs(0)).toBe(55_000);
    expect(bossSpawnMarkMs(1)).toBe(75_000);
    expect(FIRST_BOSS_CAP_PRESSURE).toBeCloseTo(curvePressure(110), 6);
    expect(curvePressure(110)).toBeCloseTo(2.4, 6);
    expect(getPressure(toCycleTime(55_000), boss)).toBeCloseTo(1.0, 6);
    expect(getPressure(toCycleTime(82_500), boss)).toBeCloseTo(1.7, 6);
    expect(getPressure(toCycleTime(110_000), boss)).toBeCloseTo(2.4, 6);
    expect(getPressure(toCycleTime(150_000), boss)).toBeCloseTo(2.4, 6);
    expect(getPressure(toCycleTime(150_000), noBoss)).toBeCloseTo(3.0, 6); // killed: the curve resumes
    expect(firstBossPressure(0)).toBeCloseTo(1.0, 6);
    expect(firstBossPressure(999_999)).toBeCloseTo(2.4, 6);
  });

  it('keeps the old grace window for later bosses', () => {
    expect(getPressure({ cycle: 1, inCycleMs: 100_000 }, boss)).toBeCloseTo(1.0 + 3.4, 6);
    expect(getPressure({ cycle: 1, inCycleMs: 150_000 }, boss)).toBeCloseTo(3.0 + 3.4, 6);
  });

  it('adds +3.4 per cycle', () => {
    expect(getPressure(toCycleTime(255_000), boss)).toBeCloseTo(4.4, 6);
    expect(getPressure(toCycleTime(200_000), noBoss)).toBeCloseTo(4.2, 6);
  });

  it('is continuous across the cycle boundary', () => {
    expect(Math.abs(getPressure(toCycleTime(180_000), noBoss) - getPressure(toCycleTime(179_999), noBoss))).toBeLessThan(0.01);
  });
});

describe('paramsFromPressure', () => {
  it('scales spawn pacing to the field width', () => {
    expect(SPAWN_WIDTH_SCALE).toBeCloseTo(480 / 720, 6);
  });

  it('maps the starting pressure', () => {
    expect(paramsFromPressure(0.4)).toEqual({
      pressure: 0.4,
      spawnIntervalMs: 805, // 1208 x 480/720
      baseEnemyHp: 1,
      enemySpeed: 124,
      enemyBulletSpeed: 188,
      enemyFireIntervalMs: 2480,
    });
  });

  it('caps every value', () => {
    const p = paramsFromPressure(100);
    expect(p.spawnIntervalMs).toBe(Math.round(PARAM_LIMITS.minSpawnIntervalMs * SPAWN_WIDTH_SCALE)); // 147
    expect(p.baseEnemyHp).toBe(PARAM_LIMITS.maxEnemyHp);
    expect(p.enemySpeed).toBe(PARAM_LIMITS.maxEnemySpeed);
    expect(p.enemyBulletSpeed).toBe(PARAM_LIMITS.maxEnemyBulletSpeed);
    expect(p.enemyFireIntervalMs).toBe(PARAM_LIMITS.minEnemyFireIntervalMs);
  });

  it('treats negative pressure as zero', () => {
    expect(paramsFromPressure(-1)).toEqual(paramsFromPressure(0));
  });
});

describe('unlockedKinds', () => {
  it.each<[number, boolean, EnemyKind[]]>([
    [0, false, ['normal']],
    [30_000, false, ['normal', 'charger']],
    [50_000, false, ['normal', 'charger', 'sniper']],
    [80_000, true, ['normal', 'charger']],
    [95_000, false, ['normal', 'charger', 'sniper', 'defender']],
    [95_000, true, ['normal', 'charger']],
    [115_000, true, ['normal', 'charger']],
    [125_000, true, ['normal', 'charger']],
    [125_000, false, ['normal', 'charger', 'sniper', 'defender', 'mine']],
    [190_000, false, ['normal', 'charger', 'sniper', 'defender', 'mine']],
    [260_000, true, ['normal', 'charger']],
    [295_000, true, ['normal', 'charger', 'sniper', 'defender', 'mine']],
  ])('at %dms bossAlive=%s', (ms, alive, expected) => {
    expect(unlockedKinds(toCycleTime(ms), { bossAlive: alive })).toEqual(expected);
  });
});

describe('kindWeights', () => {
  it('zeroes locked kinds', () => {
    const w = kindWeights(2, ['normal']);
    expect(w.charger).toBe(0);
    expect(w.normal).toBe(4);
  });

  it('gives defenders and mines no weight at pressure 0', () => {
    const w = kindWeights(0, ['normal', 'charger', 'sniper', 'defender', 'mine']);
    expect(w.defender).toBe(0);
    expect(w.mine).toBe(0);
  });
});

describe('pickKind', () => {
  const weights = { normal: 1, charger: 1, sniper: 0, defender: 0, mine: 0 };

  it.each<[number, EnemyKind]>([
    [0, 'normal'],
    [0.49, 'normal'],
    [0.5, 'charger'],
    [0.999, 'charger'],
  ])('random %d → %s', (r, kind) => {
    expect(pickKind(weights, r)).toBe(kind);
  });

  it('falls back to normal when all weights are zero', () => {
    expect(pickKind({ normal: 0, charger: 0, sniper: 0, defender: 0, mine: 0 }, 0.3)).toBe('normal');
  });
});

describe('cycle clock', () => {
  it('rolls every 180s when no boss is alive', () => {
    const c = advanceCycleClock(createCycleClock(), 200_000, false);
    expect(c).toEqual({ cycle: 1, startMs: 180_000 });
    expect(cycleTimeOf(c, 200_000)).toEqual({ cycle: 1, inCycleMs: 20_000 });
    expect(advanceCycleClock(createCycleClock(), 400_000, false)).toEqual({ cycle: 2, startMs: 360_000 });
  });

  it('holds at the cycle end while a boss is alive', () => {
    const held = advanceCycleClock(createCycleClock(), 200_000, true);
    expect(held).toEqual({ cycle: 0, startMs: 0 });
    expect(cycleTimeOf(held, 200_000)).toEqual({ cycle: 0, inCycleMs: 180_000 });
    // first boss: capped at 2.4 even while the clock holds
    expect(getPressure(cycleTimeOf(held, 200_000), { bossAlive: true })).toBeCloseTo(2.4, 6);
  });

  it('holds a later boss at its cycle end value', () => {
    const held1 = advanceCycleClock({ cycle: 1, startMs: 180_000 }, 400_000, true);
    expect(getPressure(cycleTimeOf(held1, 400_000), { bossAlive: true })).toBeCloseTo(3.8 + 3.4, 6);
  });

  it('starts the next cycle at its 35s mark when a boss dies (next boss 40s later)', () => {
    const next = restartCycleAfterBoss(createCycleClock(), 100_000);
    expect(next).toEqual({ cycle: 1, startMs: 65_000 });
    expect(cycleTimeOf(next, 100_000).inCycleMs).toBe(35_000);
    expect(cycleTimeOf(next, 140_000).inCycleMs).toBe(75_000);
    // the next frame (no boss) must not roll again
    expect(advanceCycleClock(next, 100_016, false)).toBe(next);
  });

  it('restarts the same way after a late kill', () => {
    expect(restartCycleAfterBoss(createCycleClock(), 200_000)).toEqual({ cycle: 1, startMs: 165_000 });
  });
});

describe('post-boss pressure (after the first kill)', () => {
  it.each<[number, number]>([
    [0, 1.0],
    [1999, 1.0],
    [2000, 3.8],
    [21000, 4.05],
    [40000, 4.3],
    [60000, 4.3],
  ])('%dms after the 1st kill → %d', (ms, p) => {
    expect(postBossPressure(ms, 1)).toBeCloseTo(p, 6);
  });

  it('adds 0.5 per later boss, but not to the breather', () => {
    expect(postBossPressure(2000, 2)).toBeCloseTo(4.3, 6);
    expect(postBossPressure(40000, 2)).toBeCloseTo(4.8, 6);
    expect(postBossPressure(1000, 3)).toBe(1.0);
    expect(postBossPressure(Infinity, 1)).toBeCloseTo(4.3, 6);
  });

  it('holds the 2nd boss fight at 4.0 (+0.5 per later boss)', () => {
    expect(bossFightPressure(1)).toBeCloseTo(4.0, 6);
    expect(bossFightPressure(2)).toBeCloseTo(4.5, 6);
    expect(bossFightPressure(3)).toBeCloseTo(5.0, 6);
  });

  it('overrides the cycle curve once a boss is dead', () => {
    expect(getPressure(toCycleTime(10_000), { bossAlive: false, bossesDefeated: 1, sinceBossKillMs: 21_000 })).toBeCloseTo(4.05, 6);
    expect(getPressure(toCycleTime(100_000), { bossAlive: true, bossesDefeated: 1, sinceBossKillMs: 50_000 })).toBeCloseTo(4.0, 6);
    expect(getPressure(toCycleTime(10_000), { bossAlive: false, bossesDefeated: 0 })).toBeCloseTo(curvePressure(10), 6);
  });
});

describe('beforeSecondBoss', () => {
  it('is true until the 2nd boss appears', () => {
    expect(beforeSecondBoss(0, false)).toBe(true);
    expect(beforeSecondBoss(0, true)).toBe(true);
    expect(beforeSecondBoss(1, false)).toBe(true);
  });
  it('is false from the 2nd boss on', () => {
    expect(beforeSecondBoss(1, true)).toBe(false);
    expect(beforeSecondBoss(2, false)).toBe(false);
    expect(beforeSecondBoss(2, true)).toBe(false);
    expect(beforeSecondBoss(5, false)).toBe(false);
  });
});
