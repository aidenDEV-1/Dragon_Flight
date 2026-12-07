import { describe, expect, it } from 'vitest';
import { toCycleTime } from '../../src/logic/difficulty';
import { applyBossDamage, bossKillScore, bossKindForCycle, bossMaxHp, bossPhaseFor, shouldSpawnBoss } from '../../src/logic/boss';

describe('boss rotation and HP', () => {
  it('alternates A and B by cycle', () => {
    expect([0, 1, 2, 3].map(bossKindForCycle)).toEqual(['A', 'B', 'A', 'B']);
  });

  it('grows HP by 50% per cycle', () => {
    expect(bossMaxHp(0)).toBe(350);
    expect(bossMaxHp(1)).toBe(525);
    expect(bossMaxHp(2)).toBe(700);
  });
});

describe('bossPhaseFor', () => {
  it.each([
    [350, 'P1'],
    [211, 'P1'],
    [210, 'P2'],
    [88, 'P2'],
    [87.5, 'FINAL'],
    [0, 'FINAL'],
  ])('hp %d of 350 → %s', (hp, phase) => {
    expect(bossPhaseFor(hp, 350)).toBe(phase);
  });
});

describe('shouldSpawnBoss', () => {
  it('fires when crossing 75s of a cycle with no boss alive', () => {
    expect(shouldSpawnBoss(toCycleTime(74_990), toCycleTime(75_005), false)).toBe(true);
    expect(shouldSpawnBoss(toCycleTime(75_005), toCycleTime(75_020), false)).toBe(false);
    expect(shouldSpawnBoss(toCycleTime(74_990), toCycleTime(75_005), true)).toBe(false);
    expect(shouldSpawnBoss(toCycleTime(254_990), toCycleTime(255_010), false)).toBe(true);
    expect(shouldSpawnBoss(toCycleTime(10_000), toCycleTime(76_000), false)).toBe(true);
  });

  it('does not spawn when a late-boss restart begins a new cycle at 0s', () => {
    expect(shouldSpawnBoss({ cycle: 0, inCycleMs: 180_000 }, { cycle: 1, inCycleMs: 0 }, false)).toBe(false);
    expect(shouldSpawnBoss({ cycle: 1, inCycleMs: 74_990 }, { cycle: 1, inCycleMs: 75_005 }, false)).toBe(true);
  });
});

describe('applyBossDamage', () => {
  const full = { hp: 350, maxHp: 350, phase: 'P1' as const, invulnUntilMs: 0 };

  it('changes phase with 1s invulnerability', () => {
    const r = applyBossDamage({ ...full, hp: 212 }, 5, 1000);
    expect(r.phaseChanged).toBe(true);
    expect(r.health.phase).toBe('P2');
    expect(r.health.invulnUntilMs).toBe(2000);
  });

  it('ignores damage while invulnerable unless told otherwise', () => {
    const inv = { ...full, invulnUntilMs: 5000 };
    expect(applyBossDamage(inv, 10, 1000).health.hp).toBe(350);
    expect(applyBossDamage(inv, 10, 1000, true).health.hp).toBe(340);
  });

  it('never goes below zero and reports death', () => {
    const r = applyBossDamage({ ...full, hp: 3, phase: 'FINAL' }, 10, 0);
    expect(r.health.hp).toBe(0);
    expect(r.dead).toBe(true);
    expect(r.phaseChanged).toBe(false);
  });
});

describe('cycle escalation and fortress columns', () => {
  it('shortens intervals per cycle', async () => {
    const { bossIntervalFactor } = await import('../../src/logic/boss');
    expect(bossIntervalFactor(0)).toBe(1);
    expect(bossIntervalFactor(1)).toBeCloseTo(0.8696, 4);
    expect(bossIntervalFactor(-1)).toBe(1);
  });

  it('keeps the second laser column apart from the first', async () => {
    const { pickSecondColumn } = await import('../../src/logic/boss');
    const always = (v: number) => () => v;
    expect(pickSecondColumn(always(0.5), 100)).toBe(288);
    expect(pickSecondColumn(always(0.5), 240)).toBe(360); // 288 is too close → firstX + 120
    expect(pickSecondColumn(always(0.9), 450)).toBe(330); // 486.4 too close, 570 > 536 → firstX - 120
  });
});

describe('bossKillScore', () => {
  it('gives n × 5000 for the n-th boss', () => {
    expect(bossKillScore(0)).toBe(0);
    expect(bossKillScore(1)).toBe(5000);
    expect(bossKillScore(3)).toBe(15000);
  });
});
