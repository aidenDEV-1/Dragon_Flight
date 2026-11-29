import { describe, expect, it } from 'vitest';
import { mineCount, nearPlayerChance, placeMine } from '../../src/logic/mines';

const seq = (values: number[]) => {
  let i = 0;
  return () => values[i++];
};

describe('mineCount', () => {
  it.each([
    [0, 1],
    [2, 1],
    [3.2, 2],
    [4.4, 3],
    [10, 3],
  ])('pressure %d → %d', (p, n) => {
    expect(mineCount(p)).toBe(n);
  });
});

describe('nearPlayerChance', () => {
  it('grows with pressure up to 0.7', () => {
    expect(nearPlayerChance(0)).toBe(0);
    expect(nearPlayerChance(2)).toBeCloseTo(0.3);
    expect(nearPlayerChance(10)).toBe(0.7);
  });
});

describe('placeMine', () => {
  it('places near the player when the near-roll succeeds', () => {
    expect(placeMine(seq([0, 0.5, 0.5]), { x: 200, y: 400 }, 4)).toEqual({ x: 200, y: 400 });
  });

  it('places anywhere in the field otherwise', () => {
    expect(placeMine(seq([0.99, 0, 0]), { x: 200, y: 400 }, 4)).toEqual({ x: 40, y: 120 });
    const far = placeMine(seq([0.99, 1, 1]), { x: 200, y: 400 }, 4);
    expect(far.x).toBeCloseTo(440);
    expect(far.y).toBeCloseTo(740);
  });

  it('clamps near placements to the field', () => {
    const pos = placeMine(seq([0, 0, 1]), { x: 10, y: 790 }, 4);
    expect(pos).toEqual({ x: 40, y: 740 });
  });
});
