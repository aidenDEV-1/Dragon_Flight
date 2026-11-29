import { describe, expect, it } from 'vitest';
import { PET, petFollow, petVolleyAngles, pickHomingTarget } from '../../src/logic/pet';

describe('petFollow', () => {
  const player = { x: 200, y: 600 };
  it('does not move with dt=0', () => {
    expect(petFollow({ x: 0, y: 0 }, player, 0)).toEqual({ x: 0, y: 0 });
  });
  it('reaches the slot after a full second', () => {
    expect(petFollow({ x: 0, y: 0 }, player, 1000)).toEqual({ x: 200 + PET.offsetX, y: 600 + PET.offsetY });
  });
  it('moves halfway with dt=50', () => {
    const p = petFollow({ x: 0, y: 0 }, player, 50);
    expect(p.x).toBeCloseTo((200 + PET.offsetX) / 2);
    expect(p.y).toBeCloseTo((600 + PET.offsetY) / 2);
  });
});

describe('petVolleyAngles', () => {
  it('handles 0 and 1', () => {
    expect(petVolleyAngles(0)).toEqual([]);
    expect(petVolleyAngles(1)).toEqual([-Math.PI / 2]);
  });
  it('spreads 5 missiles symmetrically over 30°', () => {
    const a = petVolleyAngles(5);
    expect(a).toHaveLength(5);
    expect(a[0]).toBeCloseTo(-Math.PI / 2 - (15 * Math.PI) / 180);
    expect(a[4]).toBeCloseTo(-Math.PI / 2 + (15 * Math.PI) / 180);
    expect(a[2]).toBeCloseTo(-Math.PI / 2);
  });
});

describe('pickHomingTarget', () => {
  it('returns null for no candidates', () => {
    expect(pickHomingTarget({ x: 0, y: 0 }, [])).toBeNull();
  });
  it('picks the nearest, first on ties', () => {
    const a = { x: 10, y: 0 };
    const b = { x: 0, y: 5 };
    const c = { x: -5, y: 0 };
    expect(pickHomingTarget({ x: 0, y: 0 }, [a, b, c])).toBe(b);
  });
});
