import { describe, expect, it } from 'vitest';
import { BOSS_ART, bossArtScale, bossHitShape, bossMouthOffsetY, FALLBACK_MOUTH_Y, pointInBossShape } from '../../src/logic/bossArt';

describe('bossArt', () => {
  it('scales the texture to 240 / 200 px wide', () => {
    expect(bossArtScale('A')).toBe(0.5);
    expect(bossArtScale('B')).toBeCloseTo(0.41667, 4);
  });

  it('puts the mouth below the centre', () => {
    expect(bossMouthOffsetY('A')).toBe(70);
    expect(bossMouthOffsetY('B')).toBeCloseTo(58.333, 2);
  });

  it('keeps the body box inside the texture, centred, covering the mouth', () => {
    const b = BOSS_ART.body;
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.y).toBeGreaterThanOrEqual(0);
    expect(b.x + b.w).toBeLessThanOrEqual(BOSS_ART.textureWidth);
    expect(b.y + b.h).toBeLessThanOrEqual(BOSS_ART.textureHeight);
    expect(b.x * 2 + b.w).toBe(BOSS_ART.textureWidth);
    expect(b.y < BOSS_ART.mouthY && BOSS_ART.mouthY < b.y + b.h).toBe(true);
  });

  it('keeps the drawn bosses origins', () => {
    expect(FALLBACK_MOUTH_Y).toEqual({ A: 31, B: 0, W: 40 });
  });
});

describe('boss hit shape', () => {
  it('maps the texture shape to world px', () => {
    const s = bossHitShape('A', 360, 120);
    expect(s.circle).toEqual({ x: 360, y: 169, r: 40 });
    expect(s.triangle).toEqual([{ x: 295, y: 63 }, { x: 425, y: 63 }, { x: 360, y: 158 }]);
    expect(bossHitShape('B', 360, 120).circle.r).toBeCloseTo(33.33, 2);
  });

  it('hits the face and chest only', () => {
    const s = bossHitShape('A', 360, 120);
    expect(pointInBossShape(s, 360, 169)).toBe(true);
    expect(pointInBossShape(s, 360, 64)).toBe(true);
    expect(pointInBossShape(s, 250, 100)).toBe(false); // left wing tip
    expect(pointInBossShape(s, 260, 200)).toBe(false); // claw
    expect(pointInBossShape(s, 360, 210)).toBe(false); // just below the circle
  });
});
