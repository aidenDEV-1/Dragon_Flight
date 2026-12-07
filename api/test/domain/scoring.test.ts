import { describe, expect, it } from 'vitest';
import { calculateScore, isValidGameResult, MAX_BOSS_SCORE, MAX_KILLS, MAX_SURVIVAL_MS } from '../../src/domain/scoring';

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
    ['negative boss score', { kills: 1, survivalMs: 1, bossScore: -1 }],
    ['fractional boss score', { kills: 1, survivalMs: 1, bossScore: 1.5 }],
    ['boss score over max', { kills: 1, survivalMs: 1, bossScore: MAX_BOSS_SCORE + 1 }],
  ])('rejects %s', (_label, value) => {
    expect(isValidGameResult(value)).toBe(false);
  });
});

describe('boss score', () => {
  it('adds the boss score to the formula', () => {
    expect(calculateScore(5, 1000, 300)).toBe(315);
  });
  it('accepts an optional integer boss score', () => {
    expect(isValidGameResult({ kills: 1, survivalMs: 1, bossScore: 5 })).toBe(true);
    expect(isValidGameResult({ kills: 1, survivalMs: 1 })).toBe(true);
  });
});
