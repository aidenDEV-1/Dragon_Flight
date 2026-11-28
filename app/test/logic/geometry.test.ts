import { describe, expect, it } from 'vitest';
import { distancePointToSegment, extendRay, isInsideCircle } from '../../src/logic/geometry';

describe('distancePointToSegment', () => {
  const seg = { x1: 0, y1: 0, x2: 10, y2: 0 };

  it('measures to the closest point on the segment', () => {
    expect(distancePointToSegment(5, 3, seg)).toBeCloseTo(3);
    expect(distancePointToSegment(-4, 3, seg)).toBeCloseTo(5);
    expect(distancePointToSegment(15, 0, seg)).toBeCloseTo(5);
  });

  it('handles zero-length segments', () => {
    expect(distancePointToSegment(3, 4, { x1: 0, y1: 0, x2: 0, y2: 0 })).toBeCloseTo(5);
  });
});

describe('extendRay', () => {
  it('extends along the angle', () => {
    expect(extendRay(0, 0, 0, 100)).toEqual({ x1: 0, y1: 0, x2: 100, y2: 0 });
    const down = extendRay(10, 10, Math.PI / 2, 50);
    expect(down.x2).toBeCloseTo(10);
    expect(down.y2).toBeCloseTo(60);
  });
});

describe('isInsideCircle', () => {
  it('includes the boundary', () => {
    expect(isInsideCircle(3, 4, 0, 0, 5)).toBe(true);
    expect(isInsideCircle(3, 4.01, 0, 0, 5)).toBe(false);
  });
});
