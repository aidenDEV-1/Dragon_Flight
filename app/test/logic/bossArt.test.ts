import { describe, expect, it } from 'vitest';
import { BOSS_ART, bossArtScale, bossMouthOffsetY, FALLBACK_MOUTH_Y } from '../../src/logic/bossArt';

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
    expect(FALLBACK_MOUTH_Y).toEqual({ A: 31, B: 0 });
  });
});
