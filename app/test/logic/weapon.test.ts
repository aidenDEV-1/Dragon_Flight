import { describe, expect, it } from 'vitest';
import { getWeaponSpec, MAX_POWER_LEVEL, nextPowerLevel, shouldDropPowerup } from '../../src/logic/weapon';

describe('getWeaponSpec', () => {
  it('has the expected shot counts per level', () => {
    expect([1, 2, 3, 4, 5].map((lv) => getWeaponSpec(lv).shots.length)).toEqual([1, 2, 3, 3, 5]);
  });

  it('clamps invalid levels', () => {
    expect(getWeaponSpec(0)).toBe(getWeaponSpec(1));
    expect(getWeaponSpec(-3)).toBe(getWeaponSpec(1));
    expect(getWeaponSpec(NaN)).toBe(getWeaponSpec(1));
    expect(getWeaponSpec(9)).toBe(getWeaponSpec(5));
  });

  it('never gets slower as the level rises', () => {
    for (let lv = 2; lv <= MAX_POWER_LEVEL; lv += 1) {
      expect(getWeaponSpec(lv).intervalMs).toBeLessThanOrEqual(getWeaponSpec(lv - 1).intervalMs);
    }
  });
});

describe('nextPowerLevel', () => {
  it('increments up to the max', () => {
    expect(nextPowerLevel(1)).toBe(2);
    expect(nextPowerLevel(MAX_POWER_LEVEL)).toBe(MAX_POWER_LEVEL);
  });
});

describe('shouldDropPowerup', () => {
  it('drops below the 12% threshold only', () => {
    expect(shouldDropPowerup(0.119)).toBe(true);
    expect(shouldDropPowerup(0.12)).toBe(false);
  });
});
