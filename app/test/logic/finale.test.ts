import { describe, expect, it } from 'vitest';
import { festivalCoinsDue, festivalOver, isFinalBossKill } from '../../src/logic/finale';

describe('gold festival', () => {
  it.each([[-1, 0], [0, 1], [49, 1], [50, 2], [4999, 100], [9999, 100]])('festivalCoinsDue(%i) = %i', (ms, n) => {
    expect(festivalCoinsDue(ms)).toBe(n);
  });

  it('ends 6.5s after the final kill', () => {
    expect(festivalOver(6499)).toBe(false);
    expect(festivalOver(6500)).toBe(true);
  });

  it('starts after the 3rd boss only', () => {
    expect(isFinalBossKill(2)).toBe(false);
    expect(isFinalBossKill(3)).toBe(true);
  });
});
