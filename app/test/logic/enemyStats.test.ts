import { describe, expect, it } from 'vitest';
import { NORMAL_HP, normalEnemyHp, CHARGER, clampToDownCone, createDefenderShield, earlyChargerStep, defenderChargeProgress, defenderFireAtOnBreak, defenderRingAlpha, defenderVolleyHit, enemyHp, fanAngles, isInvulnerableKind, steerHeading } from '../../src/logic/enemyStats';

describe('enemyHp', () => {
  it('scales base HP per kind with a minimum of 1 (charger capped at 2)', () => {
    expect(enemyHp('normal', 3)).toBe(3);
    expect(enemyHp('charger', 1)).toBe(1);
    expect(enemyHp('charger', 5)).toBe(2);
    expect(enemyHp('charger', 10)).toBe(2);
    expect(enemyHp('charger', 3)).toBe(2);
    expect(enemyHp('drone', 5)).toBe(10);
    expect(enemyHp('defender', 2)).toBe(6);
  });
});

describe('steerHeading', () => {
  it('turns by at most maxTurn', () => {
    expect(steerHeading(0, 1, 0.2)).toBeCloseTo(0.2);
    expect(steerHeading(0, -1, 0.2)).toBeCloseTo(-0.2);
  });

  it('snaps to the target when close enough', () => {
    expect(steerHeading(0, 0.1, 0.2)).toBeCloseTo(0.1);
  });

  it('takes the shortest way across ±π', () => {
    expect(steerHeading(3.0, -3.0, 0.1)).toBeCloseTo(3.1);
  });
});

describe('defender shield', () => {
  it('starts with 3 blocks and 1 body hit', () => {
    expect(createDefenderShield()).toEqual({ up: true, hitsLeft: 3, bodyHitsLeft: 1, lastVolleyId: null });
  });

  it('blocks 3 different volleys, breaking on the 3rd', () => {
    let shield = createDefenderShield();
    for (let v = 1; v <= 3; v += 1) {
      const r = defenderVolleyHit(shield, v);
      expect(r.counted).toBe(true);
      expect(r.dead).toBe(false);
      expect(r.shieldBroke).toBe(v === 3);
      shield = r.shield;
    }
    expect(shield.up).toBe(false);
    expect(shield.hitsLeft).toBe(0);
  });

  it('counts one volley once', () => {
    const first = defenderVolleyHit(createDefenderShield(), 7);
    const again = defenderVolleyHit(first.shield, 7);
    expect(again.counted).toBe(false);
    expect(again.shield.hitsLeft).toBe(2);
  });

  it('counts every call without a volley id', () => {
    const a = defenderVolleyHit(createDefenderShield());
    expect(defenderVolleyHit(a.shield).shield.hitsLeft).toBe(1);
  });

  it('dies on the 1st body hit after the shield', () => {
    let shield = createDefenderShield();
    for (let v = 1; v <= 3; v += 1) shield = defenderVolleyHit(shield, v).shield;
    expect(defenderVolleyHit(shield, 4).dead).toBe(true);
  });

  it('tough defenders (pressure >= 4.0) take 2 body hits', () => {
    expect(createDefenderShield(4.0).bodyHitsLeft).toBe(2);
    expect(createDefenderShield(3.99).bodyHitsLeft).toBe(1);
    expect(createDefenderShield().bodyHitsLeft).toBe(1);
    let shield = createDefenderShield(4.7);
    for (let v = 1; v <= 3; v += 1) shield = defenderVolleyHit(shield, v).shield;
    const b1 = defenderVolleyHit(shield, 4);
    expect(b1.dead).toBe(false);
    expect(defenderVolleyHit(b1.shield, 5).dead).toBe(true);
  });

  it('fires at once on break only when tough', () => {
    expect(defenderFireAtOnBreak(1000, 5000, 2)).toBe(1000);
    expect(defenderFireAtOnBreak(1000, 5000, 1)).toBe(2100);
    expect(defenderFireAtOnBreak(1000, 1500, 1)).toBe(1500);
  });

  it('fades the ring as blocks are used', () => {
    expect(defenderRingAlpha(3)).toBeCloseTo(0.9);
    expect(defenderRingAlpha(1)).toBeCloseTo(0.467, 3);
    expect(defenderRingAlpha(0)).toBe(0);
    for (let h = 3; h > 1; h -= 1) expect(defenderRingAlpha(h)).toBeGreaterThan(defenderRingAlpha(h - 1));
  });
});

describe('isInvulnerableKind', () => {
  it('only snipers are immune', () => {
    expect(isInvulnerableKind('sniper')).toBe(true);
    expect(isInvulnerableKind('normal')).toBe(false);
    expect(isInvulnerableKind('charger')).toBe(false);
    expect(isInvulnerableKind('defender')).toBe(false);
  });
});

describe('defender attack', () => {
  it('fans shots around the aim', () => {
    const d = Math.PI / 180;
    const a = fanAngles(3, 0, 20);
    expect(a[0]).toBeCloseTo(-10 * d);
    expect(a[1]).toBeCloseTo(0);
    expect(a[2]).toBeCloseTo(10 * d);
    expect(fanAngles(1, 0.5, 20)).toEqual([0.5]);
    expect(fanAngles(0, 0, 20)).toEqual([]);
    const five = fanAngles(5, 1, 20);
    expect(five[4] - five[0]).toBeCloseTo(20 * d);
  });

  it('reports charge progress 0 → 1', () => {
    expect(defenderChargeProgress(0, 1800, 1800)).toBe(0);
    expect(defenderChargeProgress(900, 1800, 1800)).toBeCloseTo(0.5);
    expect(defenderChargeProgress(1800, 1800, 1800)).toBe(1);
    expect(defenderChargeProgress(5000, 1800, 1800)).toBe(1);
    expect(defenderChargeProgress(0, Infinity, 1800)).toBe(0);
  });
});

describe('early charger', () => {
  const DOWN = Math.PI / 2;
  it('clamps headings to ±45° of straight down', () => {
    expect(clampToDownCone(DOWN)).toBeCloseTo(DOWN);
    expect(clampToDownCone(0)).toBeCloseTo(Math.PI / 4);
    expect(clampToDownCone(Math.PI)).toBeCloseTo((3 * Math.PI) / 4);
    expect(Math.abs(clampToDownCone(-Math.PI / 2) - DOWN)).toBeCloseTo(Math.PI / 4);
  });

  it('homes toward the player inside the cone', () => {
    const r = earlyChargerStep(DOWN, 'homing', { x: 288, y: 100 }, { x: 388, y: 600 }, 100);
    expect(r.lock).toBe('homing');
    expect(r.heading).toBeLessThan(DOWN);
    expect(DOWN - r.heading).toBeLessThanOrEqual(0.12 + 1e-9);
  });

  it('releases on a sideways dodge and turns back to straight down', () => {
    const r = earlyChargerStep(2.0, 'homing', { x: 288, y: 400 }, { x: 20, y: 500 }, 100);
    expect(r.lock).toBe('released');
    expect(r.heading).toBeCloseTo(1.6);
  });

  it('releases when the player goes above it', () => {
    expect(earlyChargerStep(DOWN, 'homing', { x: 288, y: 400 }, { x: 288, y: 200 }, 100).lock).toBe('released');
  });

  it('commits to its line 160px above the player', () => {
    expect(earlyChargerStep(1.5, 'homing', { x: 288, y: 450 }, { x: 300, y: 600 }, 100)).toEqual({ heading: 1.5, lock: 'committed' });
    expect(earlyChargerStep(1.3, 'committed', { x: 0, y: 0 }, { x: 500, y: -100 }, 100)).toEqual({ heading: 1.3, lock: 'committed' });
  });

  it('stays released, falling straight down', () => {
    const r = earlyChargerStep(DOWN, 'released', { x: 0, y: 0 }, { x: 0, y: 500 }, 100);
    expect(r.heading).toBeCloseTo(DOWN);
    expect(r.lock).toBe('released');
  });

  it('uses a 45° cone and commits at 160px', () => {
    expect(CHARGER.earlyConeRad).toBeCloseTo(Math.PI / 4);
    expect(CHARGER.earlyCommitAbovePx).toBe(160);
  });
});

describe('normalEnemyHp', () => {
  it('steps with the boss stage: 1 / 2 / 3 / 4', () => {
    expect(normalEnemyHp(0, false, Infinity)).toBe(1);
    expect(normalEnemyHp(0, true, Infinity)).toBe(2);
    expect(normalEnemyHp(1, false, 5_000)).toBe(2);
    expect(normalEnemyHp(1, false, 39_000)).toBe(2);
    expect(normalEnemyHp(1, true, 50_000)).toBe(3);
    expect(normalEnemyHp(2, false, 0)).toBe(3);
    expect(normalEnemyHp(2, false, 19_999)).toBe(3);
    expect(normalEnemyHp(2, false, 20_000)).toBe(4);
    expect(normalEnemyHp(2, true, 60_000)).toBe(4);
    expect(normalEnemyHp(3, false, 1_000)).toBe(4);
    expect(normalEnemyHp(6, true, 0)).toBe(4);
  });
  it('turns 4 twenty seconds before the 3rd boss', () => {
    expect(NORMAL_HP.lateLeadMs).toBe(20_000);
  });
});
