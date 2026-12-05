import { describe, expect, it } from 'vitest';
import { createDefenderShield, defenderChargeProgress, defenderRingAlpha, defenderVolleyHit, enemyHp, fanAngles, isInvulnerableKind, steerHeading } from '../../src/logic/enemyStats';

describe('enemyHp', () => {
  it('scales base HP per kind with a minimum of 1', () => {
    expect(enemyHp('normal', 3)).toBe(3);
    expect(enemyHp('charger', 1)).toBe(1);
    expect(enemyHp('charger', 5)).toBe(3);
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
  it('starts with 6 blocks and 2 body hits', () => {
    expect(createDefenderShield()).toEqual({ up: true, hitsLeft: 6, bodyHitsLeft: 2, lastVolleyId: null });
  });

  it('blocks 6 different volleys, breaking on the 6th', () => {
    let shield = createDefenderShield();
    for (let v = 1; v <= 6; v += 1) {
      const r = defenderVolleyHit(shield, v);
      expect(r.counted).toBe(true);
      expect(r.dead).toBe(false);
      expect(r.shieldBroke).toBe(v === 6);
      shield = r.shield;
    }
    expect(shield.up).toBe(false);
    expect(shield.hitsLeft).toBe(0);
  });

  it('counts one volley once', () => {
    const first = defenderVolleyHit(createDefenderShield(), 7);
    const again = defenderVolleyHit(first.shield, 7);
    expect(again.counted).toBe(false);
    expect(again.shield.hitsLeft).toBe(5);
  });

  it('counts every call without a volley id', () => {
    const a = defenderVolleyHit(createDefenderShield());
    expect(defenderVolleyHit(a.shield).shield.hitsLeft).toBe(4);
  });

  it('dies on the 2nd body hit after the shield', () => {
    let shield = createDefenderShield();
    for (let v = 1; v <= 6; v += 1) shield = defenderVolleyHit(shield, v).shield;
    const b1 = defenderVolleyHit(shield, 7);
    expect(b1.dead).toBe(false);
    expect(defenderVolleyHit(b1.shield, 8).dead).toBe(true);
  });

  it('fades the ring as blocks are used', () => {
    expect(defenderRingAlpha(6)).toBeCloseTo(0.9);
    expect(defenderRingAlpha(1)).toBeCloseTo(0.358, 3);
    expect(defenderRingAlpha(0)).toBe(0);
    for (let h = 6; h > 1; h -= 1) expect(defenderRingAlpha(h)).toBeGreaterThan(defenderRingAlpha(h - 1));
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
