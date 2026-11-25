import { describe, expect, it } from 'vitest';
import { calculateScore } from '@shared/scoring';

describe('@shared alias', () => {
  it('resolves the server scoring module', () => {
    expect(calculateScore(1, 1000)).toBe(11);
  });
});
