import { describe, expect, it } from 'vitest';
import { DRAGON_INFO, STAGE_LABEL } from '../../src/config/dragons';
import { SKIN_IDS } from '../../src/logic/skins';

describe('dragon names', () => {
  it('every dragon has its own name and a description', () => {
    for (const id of SKIN_IDS) {
      expect(DRAGON_INFO[id].name.length).toBeGreaterThan(0);
      expect(DRAGON_INFO[id].desc.length).toBeGreaterThan(0);
    }
    expect(new Set(SKIN_IDS.map((id) => DRAGON_INFO[id].name)).size).toBe(SKIN_IDS.length);
    expect(STAGE_LABEL).toEqual({ 1: 'Ⅰ', 2: 'Ⅱ', 3: 'Ⅲ' });
  });
});
