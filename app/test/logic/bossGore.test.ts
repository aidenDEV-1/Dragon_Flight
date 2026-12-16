import { describe, expect, it } from 'vitest';
import { DRAGON_PIECES, DRIP, faceBlend, faceDamageStage, gridPieces, pieceLaunch, SPRAY, sprayAngle } from '../../src/logic/bossGore';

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

describe('blood spray', () => {
  it('sprays to the sides and down, never straight up', () => {
    expect(SPRAY.angleMin <= 0 && SPRAY.angleMax >= 180).toBe(true);
    expect(SPRAY.angleMin <= 270 && 270 <= SPRAY.angleMax).toBe(false);
    expect(SPRAY.angleMin <= -90 && -90 <= SPRAY.angleMax).toBe(false);
  });

  it('rotates streaks along their flight', () => {
    expect(sprayAngle(1, 0)).toBeCloseTo(0, 6);
    expect(sprayAngle(0, 1)).toBeCloseTo(90, 6);
    expect(sprayAngle(-1, 0)).toBeCloseTo(180, 6);
    expect(sprayAngle(0, -1)).toBeCloseTo(-90, 6);
  });

  it('drips fall straight down', () => {
    expect(DRIP.angleMin < 90 && 90 < DRIP.angleMax).toBe(true);
  });
});

describe('boss shatter', () => {
  it('cuts the dragon into 6 named pieces covering the texture', () => {
    expect(DRAGON_PIECES).toHaveLength(6);
    expect(new Set(DRAGON_PIECES.map((p) => p.name)).size).toBe(6);
    for (const p of DRAGON_PIECES) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.x + p.w).toBeLessThanOrEqual(480);
      expect(p.y + p.h).toBeLessThanOrEqual(448);
    }
    expect(DRAGON_PIECES.reduce((a, p) => a + p.w * p.h, 0)).toBeGreaterThanOrEqual(480 * 448);
  });

  it('splits the drawn boss 2x2 without gaps', () => {
    for (const [w, h] of [[240, 128], [281, 161]]) {
      const g = gridPieces(w, h);
      expect(g).toHaveLength(4);
      expect(g.reduce((a, p) => a + p.w * p.h, 0)).toBe(w * h);
    }
  });

  it('launches pieces away from the centre with a lift', () => {
    expect(pieceLaunch(-10, 0, () => 0)).toEqual({ vx: -180, vy: -160, spinDeg: -180 });
    const up = pieceLaunch(0, 0, () => 0.99);
    expect(up.vx).toBe(0);
    expect(up.vy).toBeLessThan(-160);
    expect(up.spinDeg).toBeGreaterThan(0);
  });
});
