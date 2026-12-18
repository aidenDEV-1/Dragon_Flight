import { describe, expect, it } from 'vitest';
import { addSkinPull, equippedLook, equipSkin, loadSkins, maxStage, nextStage, skinCopies, SKINS_KEY, stageForCopies } from '../../src/logic/skins';

const memStorage = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};
const none = { violet: 0, jade: 0, ice: 0, ember: 0, pearl: 0, obsidian: 0 };
const ones = { violet: 1, jade: 1, ice: 1, ember: 1, pearl: 1, obsidian: 1 } as const;
const empty = { equipped: 'violet', pulls: none, stage: ones };

describe('skins', () => {
  it('reads an empty, broken or missing save as violet stage I with nothing pulled', () => {
    expect(loadSkins(memStorage())).toEqual(empty);
    expect(loadSkins(memStorage({ [SKINS_KEY]: '{oops' }))).toEqual(empty);
    expect(loadSkins(null)).toEqual(empty);
  });

  it('reads the 2026-12-16 save shape as it is', () => {
    expect(loadSkins(memStorage({ [SKINS_KEY]: '{"equipped":"jade","pulls":{"jade":1}}' }))).toEqual({ equipped: 'jade', pulls: { ...none, jade: 1 }, stage: ones });
  });

  it('falls back to violet when the equipped dragon is not owned', () => {
    expect(loadSkins(memStorage({ [SKINS_KEY]: '{"equipped":"jade","pulls":{"jade":0}}' })).equipped).toBe('violet');
  });

  it('keeps good counts and drops broken ones', () => {
    const s = memStorage({ [SKINS_KEY]: '{"equipped":"jade","pulls":{"jade":2,"ice":-1,"ember":"3"}}' });
    expect(loadSkins(s).pulls).toEqual({ ...none, jade: 2 });
  });

  it('never shows a stage the copies do not open', () => {
    const s = memStorage({ [SKINS_KEY]: '{"equipped":"jade","pulls":{"jade":3},"stage":{"jade":3,"ice":2,"violet":"2"}}' });
    expect(loadSkins(s).stage).toEqual({ ...ones, jade: 2 });
  });

  it('counts copies (violet starts with one) and opens stages at 3 and 8', () => {
    const st = loadSkins(memStorage());
    expect(skinCopies(st, 'violet')).toBe(1);
    expect(skinCopies({ ...st, pulls: { ...none, violet: 2 } }, 'violet')).toBe(3);
    expect([0, 1, 2, 3, 7, 8, 99].map(stageForCopies)).toEqual([0, 1, 1, 2, 2, 3, 3]);
    const withJade = (n: number) => ({ ...st, pulls: { ...none, jade: n } });
    expect(nextStage(withJade(1), 'jade')).toEqual({ stage: 2, copies: 3 });
    expect(nextStage(withJade(3), 'jade')).toEqual({ stage: 3, copies: 8 });
    expect(nextStage(withJade(8), 'jade')).toBeNull();
  });

  it('equips an owned dragon at an open stage, lower stages included', () => {
    const s = memStorage();
    expect(equipSkin({ skin: 'ice' }, s)).toBe(false);
    expect(s.m.has(SKINS_KEY)).toBe(false);
    addSkinPull('ice', s);
    expect(equipSkin({ skin: 'ice' }, s)).toBe(true);
    expect(equippedLook(loadSkins(s))).toEqual({ skin: 'ice', stage: 1 });
    expect(equipSkin({ skin: 'ice', stage: 2 }, s)).toBe(false);
    addSkinPull('ice', s);
    addSkinPull('ice', s);
    expect(equipSkin({ skin: 'ice', stage: 2 }, s)).toBe(true);
    expect(equippedLook(loadSkins(s))).toEqual({ skin: 'ice', stage: 2 });
    expect(equipSkin({ skin: 'ice', stage: 1 }, s)).toBe(true);
    expect(loadSkins(s).stage.ice).toBe(1);
  });

  it('violet evolves from its free copy plus pulls', () => {
    const s = memStorage();
    addSkinPull('violet', s);
    const st = addSkinPull('violet', s);
    expect(skinCopies(st, 'violet')).toBe(3);
    expect(maxStage(st, 'violet')).toBe(2);
    expect(equipSkin({ skin: 'violet', stage: 2 }, s)).toBe(true);
  });

  it('a pull keeps the chosen stage', () => {
    const s = memStorage({ [SKINS_KEY]: '{"equipped":"ice","pulls":{"ice":3},"stage":{"ice":2}}' });
    for (let i = 0; i < 5; i++) addSkinPull('ice', s);
    const st = loadSkins(s);
    expect(st.pulls.ice).toBe(8);
    expect(st.stage.ice).toBe(2);
  });
});
