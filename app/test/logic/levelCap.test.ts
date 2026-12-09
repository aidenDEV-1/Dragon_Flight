import { describe, expect, it } from 'vitest';
import { allowPowerDrop, powerLevelCap } from '../../src/logic/levelCap';

describe('powerLevelCap', () => {
  it.each([
    [0, false, 6],
    [0, true, 11],
    [1, false, 17],
    [1, true, 22],
    [2, false, 27],
    [2, true, 32],
    [3, false, 32],
    [5, true, 32],
  ])('bossesDefeated=%i bossAlive=%s → Lv%i', (defeated, alive, cap) => {
    expect(powerLevelCap(defeated, alive)).toBe(cap);
  });
});

describe('allowPowerDrop', () => {
  it('counts falling P toward the cap', () => {
    expect(allowPowerDrop(7, 0, 8, 21)).toBe(true);
    expect(allowPowerDrop(7, 1, 8, 21)).toBe(false);
    expect(allowPowerDrop(8, 0, 8, 21)).toBe(false);
  });

  it('never goes past the max level', () => {
    expect(allowPowerDrop(20, 0, 24, 21)).toBe(true);
    expect(allowPowerDrop(20, 1, 24, 21)).toBe(false);
  });

  it('always allows P at max level (rapid fire)', () => {
    expect(allowPowerDrop(21, 5, 8, 21)).toBe(true);
  });
});
