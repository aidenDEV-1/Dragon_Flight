import { describe, expect, it } from 'vitest';
import { BLOOD, faceBlend, faceDamageStage, hitFountain } from '../../src/logic/bossGore';

describe('faceDamageStage', () => {
  it('rises at 75 / 50 / 25%', () => {
    expect(faceDamageStage(350, 350)).toBe(0);
    expect(faceDamageStage(263, 350)).toBe(0);
    expect(faceDamageStage(262.5, 350)).toBe(1);
    expect(faceDamageStage(175, 350)).toBe(2);
    expect(faceDamageStage(87.5, 350)).toBe(3);
    expect(faceDamageStage(0, 350)).toBe(3);
    expect(faceDamageStage(10, 0)).toBe(3);
  });
});

describe('faceBlend', () => {
  it('fades the overlays in between the stops', () => {
    expect(faceBlend(350, 350)).toEqual({ lo: -1, hi: 0, t: 0 });
    expect(faceBlend(306.25, 350).t).toBeCloseTo(0.5);
    // exactly on a stop: the end of the upper segment, the same picture as the start of the next
    const shown = (hp: number) => { const b = faceBlend(hp, 350); return b.lo + 1 + b.t; };
    expect(shown(262.5)).toBe(1);
    expect(faceBlend(262.4, 350)).toMatchObject({ lo: 0, hi: 1 });
    const b60 = faceBlend(210, 350);
    expect([b60.lo, b60.hi]).toEqual([0, 1]);
    expect(b60.t).toBeCloseTo(0.6);
    expect(shown(87.5)).toBe(3);
    expect(faceBlend(87.4, 350)).toMatchObject({ lo: 2, hi: 3 });
    expect(faceBlend(0, 350)).toEqual({ lo: 2, hi: 3, t: 1 });
    expect(faceBlend(-5, 350).t).toBe(1);
    expect(faceBlend(10, 0)).toEqual({ lo: 2, hi: 3, t: 1 });
  });

  it('builds up continuously (never drops, no jumps)', () => {
    let prev = -1;
    for (let i = 1000; i >= 0; i -= 1) {
      const b = faceBlend(i, 1000);
      const shown = b.lo + 1 + b.t;
      expect(shown).toBeGreaterThanOrEqual(prev - 1e-9);
      if (prev >= 0) expect(shown - prev).toBeLessThan(0.01);
      prev = shown;
    }
  });
});

describe('hitFountain', () => {
  it('picks the stage image and size', () => {
    expect(hitFountain(0)).toEqual({ index: 0, width: 77 });
    expect(hitFountain(1)).toEqual({ index: 0, width: 110 });
    expect(hitFountain(2)).toEqual({ index: 1, width: 110 });
    expect(hitFountain(3)).toEqual({ index: 2, width: 110 });
  });

  it('sprays upward', () => {
    expect(BLOOD.angleMin < 270 && 270 < BLOOD.angleMax).toBe(true);
  });
});
