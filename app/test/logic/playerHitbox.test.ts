import { describe, expect, it } from 'vitest';
import { DRAGON_HITBOX, hitboxAt, PLAYER_HITBOX, pointInConvex, polygonHitsBeam, polygonHitsCircle, polygonHitsRect, polygonsOverlap } from '../../src/logic/playerHitbox';

const P = DRAGON_HITBOX;

describe('dragon hitbox', () => {
  it('contains the body, not the area outside the head', () => {
    expect(pointInConvex(P, 0, 0)).toBe(true);
    expect(pointInConvex(P, 0, -21)).toBe(false);
    expect(pointInConvex(P, -7, 6)).toBe(true);
    expect(pointInConvex(P, 6, -20)).toBe(false);
  });

  it('ignores bullets grazing the wings or the tail, but not the wide head', () => {
    expect(polygonHitsCircle(P, -15, -5, 4)).toBe(false);
    expect(polygonHitsCircle(P, -6, -19, 4)).toBe(true);
    expect(polygonHitsCircle(P, 0, 18, 4)).toBe(false);
  });

  it('collides with rects over the body only', () => {
    expect(polygonHitsRect(P, -2, -2, 4, 4)).toBe(true);
    expect(polygonHitsRect(P, -22, -8, 8, 8)).toBe(false);
  });

  it('collides with beams crossing or grazing the body', () => {
    expect(polygonHitsBeam(P, { x1: -100, y1: 0, x2: 100, y2: 0 }, 2)).toBe(true);
    expect(polygonHitsBeam(P, { x1: -100, y1: -30, x2: 100, y2: -30 }, 2)).toBe(false);
    expect(polygonHitsBeam(P, { x1: -100, y1: -22, x2: 100, y2: -22 }, 3)).toBe(true);
  });

  it('moves with the sprite', () => {
    const p0 = hitboxAt(10, 20)[0];
    expect(p0.x).toBeCloseTo(10 - 4 * 1.4);
    expect(p0.y).toBeCloseTo(20 - 20 * 1.4);
    expect(PLAYER_HITBOX[2].x).toBeCloseTo(7 * 1.4);
  });
});

describe('polygonsOverlap', () => {
  const sq = (x: number, y: number, w: number) => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + w }, { x, y: y + w }];
  it('detects overlapping and separate polygons', () => {
    expect(polygonsOverlap(sq(0, 0, 10), sq(5, 5, 10))).toBe(true);
    expect(polygonsOverlap(sq(0, 0, 10), sq(20, 0, 10))).toBe(false);
  });
  it('uses the hypotenuse, not the bounding box', () => {
    const tri = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 10 }];
    expect(polygonsOverlap(tri, [{ x: 8, y: 8 }, { x: 12, y: 8 }, { x: 12, y: 12 }, { x: 8, y: 12 }])).toBe(false);
  });
});
