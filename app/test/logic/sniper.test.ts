import { describe, expect, it } from 'vitest';
import { EdgeSide, fireAgeMs, pickEdgeSide, pickSniperMode, SniperMode, sniperTimeline } from '../../src/logic/sniper';

describe('sniperTimeline', () => {
  it.each([
    [0, 'enter', 0],
    [599, 'enter', 0],
    [600, 'align', 0],
    [899, 'align', 0],
    [900, 'telegraph', 0],
    [1399, 'telegraph', 0],
    [1400, 'cooldown', 0],
    [2600, 'align', 1],
    [6600, 'leave', 3],
  ])('age %d → %s #%d', (age, phase, shot) => {
    expect(sniperTimeline(age)).toEqual({ phase, shotIndex: shot });
  });

  it('fires at the end of each telegraph', () => {
    expect(fireAgeMs(0)).toBe(1400);
    expect(fireAgeMs(2)).toBe(5400);
  });
});

describe('random picks', () => {
  it.each<[number, SniperMode, EdgeSide]>([
    [0, 'edge', 'top'],
    [0.3333, 'edge', 'top'],
    [0.34, 'diagonal', 'left'],
    [0.6666, 'diagonal', 'left'],
    [0.67, 'laser', 'right'],
    [0.999, 'laser', 'right'],
  ])('%d → %s / %s', (r, mode, side) => {
    expect(pickSniperMode(r)).toBe(mode);
    expect(pickEdgeSide(r)).toBe(side);
  });
});
