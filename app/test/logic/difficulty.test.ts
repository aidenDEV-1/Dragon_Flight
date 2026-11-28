import { describe, expect, it } from 'vitest';
import {
  CURVE_POINTS,
  curvePressure,
  EnemyKind,
  getPressure,
  kindWeights,
  paramsFromPressure,
  PARAM_LIMITS,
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
    expect(getPressure(30_000, noBoss)).toBeCloseTo(1.0, 6);
    expect(getPressure(100_000, noBoss)).toBeCloseTo(2.2, 6);
  });

  it('holds 1.0 while a boss is alive between 75s and 110s', () => {
    expect(getPressure(75_000, boss)).toBeCloseTo(1.0, 6);
    expect(getPressure(100_000, boss)).toBeCloseTo(1.0, 6);
    expect(getPressure(110_000, boss)).toBeCloseTo(curvePressure(110), 6);
    expect(curvePressure(110)).toBeCloseTo(2.4, 6);
  });

  it('adds +3.4 per cycle', () => {
    expect(getPressure(255_000, boss)).toBeCloseTo(4.4, 6);
    expect(getPressure(200_000, noBoss)).toBeCloseTo(4.2, 6);
  });

  it('is continuous across the cycle boundary', () => {
    expect(Math.abs(getPressure(180_000, noBoss) - getPressure(179_999, noBoss))).toBeLessThan(0.01);
  });
});

describe('paramsFromPressure', () => {
  it('maps the starting pressure', () => {
    expect(paramsFromPressure(0.4)).toEqual({
      pressure: 0.4,
      spawnIntervalMs: 1208,
      baseEnemyHp: 1,
      enemySpeed: 124,
      enemyBulletSpeed: 188,
      enemyFireIntervalMs: 2480,
    });
  });

  it('caps every value', () => {
    const p = paramsFromPressure(100);
    expect(p.spawnIntervalMs).toBe(PARAM_LIMITS.minSpawnIntervalMs);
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
    [115_000, true, ['normal', 'charger', 'sniper', 'defender']],
    [125_000, false, ['normal', 'charger', 'sniper', 'defender', 'mine']],
    [190_000, false, ['normal', 'charger', 'sniper', 'defender', 'mine']],
    [260_000, true, ['normal', 'charger']],
  ])('at %dms bossAlive=%s', (ms, alive, expected) => {
    expect(unlockedKinds(ms, { bossAlive: alive })).toEqual(expected);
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
