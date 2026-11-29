import { describe, expect, it } from 'vitest';
import { createDefenderShield, defenderHit, enemyHp, isInvulnerableKind, steerHeading } from '../../src/logic/enemyStats';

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
  it('grows with pressure', () => {
    expect(createDefenderShield(0).hitsLeft).toBe(6);
    expect(createDefenderShield(4).hitsLeft).toBe(8);
  });

  it('halves damage for 6 hits, then takes 125%', () => {
    let shield = createDefenderShield(0);
    for (let i = 0; i < 6; i += 1) {
      const r = defenderHit(shield);
      expect(r.damage).toBe(0.5);
      shield = r.shield;
    }
    expect(shield.up).toBe(false);
    expect(defenderHit(shield).damage).toBe(1.25);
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
