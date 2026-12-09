import { describe, expect, it } from 'vitest';
import { CRESCENT_STYLES, isCrescentLook } from '../../src/config/crescent';
import { getWeaponSpec } from '../../src/logic/weapon';

describe('crescent look', () => {
  it('tells crescents from bolts', () => {
    expect(isCrescentLook('crescentInferno')).toBe(true);
    expect(isCrescentLook('bolt7')).toBe(false);
    for (let lv = 9; lv <= 21; lv += 1) expect(isCrescentLook(getWeaponSpec(lv).look)).toBe(true);
  });

  it('uses a different color for each level band', () => {
    const colors = Object.values(CRESCENT_STYLES).map((s) => s.color);
    expect(new Set(colors).size).toBe(11);
  });
});
