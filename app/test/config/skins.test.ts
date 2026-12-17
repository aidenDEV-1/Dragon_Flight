import { describe, expect, it } from 'vitest';
import { CRESCENT_STYLES } from '../../src/config/crescent';
import { SKIN_PALETTES } from '../../src/config/skins';
import { NEW_SKINS, SKIN_IDS } from '../../src/logic/skins';

describe('skin palettes', () => {
  it('keeps the violet crescent colors', () => {
    for (const [k, s] of Object.entries(CRESCENT_STYLES)) expect(SKIN_PALETTES.violet.crescent[k as keyof typeof CRESCENT_STYLES]).toBe(s.color);
  });

  it('has 11 different crescent colors for every skin', () => {
    for (const id of SKIN_IDS) {
      const colors = Object.values(SKIN_PALETTES[id].crescent);
      expect(colors).toHaveLength(11);
      expect(new Set(colors).size).toBe(11);
    }
  });

  it('gives every new skin its own Lv21 color', () => {
    for (const id of NEW_SKINS) expect(SKIN_PALETTES[id].crescent.dragon21).not.toBe(SKIN_PALETTES.violet.crescent.dragon21);
  });
});
