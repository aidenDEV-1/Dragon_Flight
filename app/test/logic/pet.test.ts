import { describe, expect, it } from 'vitest';
import { PET, petFollow, petLineOffsets } from '../../src/logic/pet';

describe('petFollow', () => {
  const player = { x: 200, y: 600 };
  it('does not move with dt=0', () => {
    expect(petFollow({ x: 0, y: 0 }, player, 0)).toEqual({ x: 0, y: 0 });
  });
  it('reaches the slot after a full second', () => {
    expect(petFollow({ x: 0, y: 0 }, player, 1000)).toEqual({ x: 200 + PET.offsetX, y: 600 + PET.offsetY });
  });
  it('can follow the right-hand slot', () => {
    expect(petFollow({ x: 0, y: 0 }, player, 1000, PET.pet2OffsetX).x).toBe(200 + 34);
  });
  it('moves halfway with dt=50', () => {
    const p = petFollow({ x: 0, y: 0 }, player, 50);
    expect(p.x).toBeCloseTo((200 + PET.offsetX) / 2);
    expect(p.y).toBeCloseTo((600 + PET.offsetY) / 2);
  });
});

describe('petLineOffsets', () => {
  it('handles 0 and 1', () => {
    expect(petLineOffsets(0)).toEqual([]);
    expect(petLineOffsets(1)).toEqual([0]);
  });
  it('spaces shots 6px apart around the pet', () => {
    expect(petLineOffsets(3)).toEqual([-6, 0, 6]);
    const five = petLineOffsets(5);
    expect(five.reduce((a, b) => a + b, 0)).toBe(0);
    expect([five[0], five[4]]).toEqual([-12, 12]);
  });
});
