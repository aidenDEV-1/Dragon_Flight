import { describe, expect, it } from 'vitest';
import { loadUltIntroSeen, markUltIntroSeen, ULT_INTRO_KEY, ULT_INTRO_TEXT } from '../../src/logic/ultIntro';

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe('ult intro flag', () => {
  it('is unseen on a fresh browser and seen after marking', () => {
    const s = memory();
    expect(loadUltIntroSeen(s)).toBe(false);
    markUltIntroSeen(s);
    expect(s.getItem(ULT_INTRO_KEY)).toBe('1');
    expect(loadUltIntroSeen(s)).toBe(true);
  });

  it('treats missing or broken storage as unseen and never throws', () => {
    expect(loadUltIntroSeen(null)).toBe(false);
    const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    expect(loadUltIntroSeen(broken)).toBe(false);
    expect(() => markUltIntroSeen(broken)).not.toThrow();
  });

  it('describes Lv22 / 23 / 24 and the move speed', () => {
    expect(ULT_INTRO_TEXT.levels.map((l) => l.slice(0, 4))).toEqual(['Lv22', 'Lv23', 'Lv24']);
    expect(ULT_INTRO_TEXT.levels[0]).toContain('이동 속도 +20%');
  });
});
