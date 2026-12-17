import { describe, expect, it } from 'vitest';
import { addSkinPull, equipSkin, loadSkins, SKINS_KEY } from '../../src/logic/skins';

const memStorage = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};
const none = { jade: 0, ice: 0, ember: 0, pearl: 0, obsidian: 0 };

describe('skins', () => {
  it('reads an empty, broken or missing save as violet with nothing pulled', () => {
    expect(loadSkins(memStorage())).toEqual({ equipped: 'violet', pulls: none });
    expect(loadSkins(memStorage({ [SKINS_KEY]: '{oops' }))).toEqual({ equipped: 'violet', pulls: none });
    expect(loadSkins(null)).toEqual({ equipped: 'violet', pulls: none });
  });

  it('falls back to violet when the equipped skin is not owned', () => {
    expect(loadSkins(memStorage({ [SKINS_KEY]: '{"equipped":"jade","pulls":{"jade":0}}' })).equipped).toBe('violet');
  });

  it('keeps good counts and drops broken ones', () => {
    const s = memStorage({ [SKINS_KEY]: '{"equipped":"jade","pulls":{"jade":2,"ice":-1,"ember":"3"}}' });
    expect(loadSkins(s)).toEqual({ equipped: 'jade', pulls: { ...none, jade: 2 } });
  });

  it('equips a skin only once it is pulled; duplicates only count', () => {
    const s = memStorage();
    expect(equipSkin('ice', s)).toBe(false);
    expect(s.m.has(SKINS_KEY)).toBe(false);
    expect(addSkinPull('ice', s).pulls.ice).toBe(1);
    expect(equipSkin('ice', s)).toBe(true);
    expect(loadSkins(s).equipped).toBe('ice');
    expect(addSkinPull('ice', s)).toEqual({ equipped: 'ice', pulls: { ...none, ice: 2 } });
  });

  it('always equips violet', () => {
    const s = memStorage();
    expect(equipSkin('violet', s)).toBe(true);
    expect(loadSkins(s).equipped).toBe('violet');
  });
});
