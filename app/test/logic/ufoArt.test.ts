import { describe, expect, it } from 'vitest';
import type { ShipKind } from '../../src/logic/enemyStats';
import { UFO_BODY, UFO_FACE, UFO_SIZE, ufoBodyCircle, ufoFaceCircle } from '../../src/logic/ufoArt';

const KINDS: ShipKind[] = ['normal', 'charger', 'defender', 'sniper', 'drone'];

describe('ufoArt', () => {
  it('normal body circle in HD texture px', () => {
    const b = ufoBodyCircle('normal', 2);
    expect(b.radius).toBeCloseTo(28.8);
    expect(b.offsetX).toBeCloseTo(7.2);
    expect(b.offsetY).toBeCloseTo(11.52);
  });

  it('defender body circle covers the shield bubble', () => {
    const b = ufoBodyCircle('defender', 2);
    expect(b.radius).toBeCloseTo(38.64);
    expect(b.offsetX).toBeCloseTo(3.36);
    expect(b.offsetY).toBeCloseTo(3.36);
  });

  it('every body circle fits inside its texture', () => {
    for (const kind of KINDS) {
      const b = ufoBodyCircle(kind, 2);
      const size = UFO_SIZE[kind] * 2;
      expect(b.offsetX).toBeGreaterThanOrEqual(0);
      expect(b.offsetY).toBeGreaterThanOrEqual(0);
      expect(b.offsetX + 2 * b.radius).toBeLessThanOrEqual(size + 1e-9);
      expect(b.offsetY + 2 * b.radius).toBeLessThanOrEqual(size + 1e-9);
    }
  });

  it('drone face window in texture px', () => {
    const f = ufoFaceCircle('drone', 2);
    expect(f.cx).toBeCloseTo(26);
    expect(f.cy).toBeCloseTo(22.88);
    expect(f.r).toBeCloseTo(13.52);
  });

  it('defender face window is smaller (the bubble fits the square)', () => {
    const f = ufoFaceCircle('defender', 2);
    expect(f.cx).toBeCloseTo(42.84);
    expect(f.cy).toBeCloseTo(37.8);
    expect(f.r).toBeCloseTo(20.16);
  });

  it('the face window sits inside the hit circle', () => {
    for (const kind of KINDS) {
      const b = UFO_BODY[kind];
      const f = UFO_FACE[kind];
      const d = Math.hypot(f.cx - b.cx, f.cy - b.cy);
      expect(d + f.r).toBeLessThanOrEqual(b.r + 1e-9);
    }
  });
});
