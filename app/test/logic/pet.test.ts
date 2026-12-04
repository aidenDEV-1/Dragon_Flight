import { describe, expect, it } from 'vitest';
import { PET, petAimAngles, petFollow, pickPetTarget } from '../../src/logic/pet';

describe('petFollow', () => {
  const player = { x: 200, y: 600 };
  it('does not move with dt=0', () => {
    expect(petFollow({ x: 0, y: 0 }, player, 0)).toEqual({ x: 0, y: 0 });
  });
  it('reaches the slot after a full second', () => {
    expect(petFollow({ x: 0, y: 0 }, player, 1000)).toEqual({ x: 200 + PET.offsetX, y: 600 + PET.offsetY });
  });
  it('can follow the right-hand slot', () => {
    expect(petFollow({ x: 0, y: 0 }, player, 1000, PET.pet2OffsetX).x).toBe(200 + 24);
  });
  it('moves halfway with dt=50', () => {
    const p = petFollow({ x: 0, y: 0 }, player, 50);
    expect(p.x).toBeCloseTo((200 + PET.offsetX) / 2);
    expect(p.y).toBeCloseTo((600 + PET.offsetY) / 2);
  });
});

describe('petAimAngles', () => {
  it('handles 0 and 1', () => {
    expect(petAimAngles(0, 1)).toEqual([]);
    expect(petAimAngles(1, 0.3)).toEqual([0.3]);
  });
  it('fans 5 shots over 16° around the aim', () => {
    const aim = -2;
    const a = petAimAngles(5, aim);
    expect(a).toHaveLength(5);
    expect(a[4] - a[0]).toBeCloseTo((16 * Math.PI) / 180);
    expect(a[2]).toBeCloseTo(aim);
  });
});

describe('pickPetTarget', () => {
  it('returns null for no candidates', () => {
    expect(pickPetTarget({ x: 0, y: 0 }, [])).toBeNull();
  });
  it('picks the nearest, first on ties', () => {
    const a = { x: 10, y: 0 };
    const b = { x: 0, y: 5 };
    const c = { x: -5, y: 0 };
    expect(pickPetTarget({ x: 0, y: 0 }, [a, b, c])).toBe(b);
  });
});
