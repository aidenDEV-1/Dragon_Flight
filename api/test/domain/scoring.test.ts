import { describe, expect, it } from 'vitest';
import { calculateScore, isValidGameResult, MAX_KILLS, MAX_SURVIVAL_MS } from '../../src/domain/scoring';

describe('calculateScore', () => {
  it('returns 0 for an empty run', () => {
    expect(calculateScore(0, 0)).toBe(0);
  });

  it('floors partial seconds', () => {
    expect(calculateScore(5, 999)).toBe(5);
    expect(calculateScore(5, 1000)).toBe(15);
  });

  it('combines kills and whole seconds', () => {
    expect(calculateScore(12, 83_456)).toBe(842);
  });
});

describe('isValidGameResult', () => {
  it('accepts valid integers and ignores extra fields', () => {
    expect(isValidGameResult({ kills: 3, survivalMs: 1500 })).toBe(true);
    expect(isValidGameResult({ kills: 3, survivalMs: 1500, name: 'x' })).toBe(true);
    expect(isValidGameResult({ kills: MAX_KILLS, survivalMs: MAX_SURVIVAL_MS })).toBe(true);
  });

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['array', []],
    ['empty object', {}],
    ['negative kills', { kills: -1, survivalMs: 0 }],
    ['fractional kills', { kills: 1.5, survivalMs: 0 }],
    ['string kills', { kills: '3', survivalMs: 0 }],
    ['survival over max', { kills: 0, survivalMs: MAX_SURVIVAL_MS + 1 }],
    ['kills over max', { kills: MAX_KILLS + 1, survivalMs: 0 }],
    ['NaN', { kills: NaN, survivalMs: 0 }],
    ['Infinity', { kills: Infinity, survivalMs: 0 }],
  ])('rejects %s', (_label, value) => {
    expect(isValidGameResult(value)).toBe(false);
  });
});
