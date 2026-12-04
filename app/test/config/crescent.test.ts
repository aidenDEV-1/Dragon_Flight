import { describe, expect, it } from 'vitest';
import { CRESCENT_GEOM, CRESCENT_STYLES, CRESCENT_TEXTURE, isCrescentLook } from '../../src/config/crescent';
import { getWeaponSpec } from '../../src/logic/weapon';

describe('crescent look', () => {
  it('pads a 14px crescent into a 24x21 texture', () => {
    expect(CRESCENT_TEXTURE).toEqual({ width: 24, height: 21 });
    expect(CRESCENT_GEOM.bodyWidth).toBe(CRESCENT_GEOM.radius * 2);
  });

  it('keeps every glow layer inside the pad', () => {
    for (const style of Object.values(CRESCENT_STYLES)) {
      const widest = Math.max(...style.glow.map(([w]) => w));
      expect(widest / 2).toBeLessThanOrEqual(CRESCENT_GEOM.pad);
    }
  });

  it('tells crescents from bolts', () => {
    expect(isCrescentLook('crescentInferno')).toBe(true);
    expect(isCrescentLook('bolt7')).toBe(false);
    for (let lv = 9; lv <= 21; lv += 1) expect(isCrescentLook(getWeaponSpec(lv).look)).toBe(true);
  });

  it('uses a different color for each level band', () => {
    const colors = Object.values(CRESCENT_STYLES).map((s) => s.color);
    expect(new Set(colors).size).toBe(6);
  });
});
