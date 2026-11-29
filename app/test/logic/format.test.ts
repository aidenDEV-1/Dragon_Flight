import { describe, expect, it } from 'vitest';
import { formatClock } from '../../src/logic/format';

describe('formatClock', () => {
  it.each([
    [0, false, '00:00'],
    [59_999, false, '00:59'],
    [60_000, false, '01:00'],
    [83_456, true, '01:23.4'],
    [7_503_000, false, '125:03'],
    [-5, false, '00:00'],
    [NaN, true, '00:00.0'],
  ])('formatClock(%d, %s) = %s', (ms, tenths, expected) => {
    expect(formatClock(ms, tenths)).toBe(expected);
  });
});
