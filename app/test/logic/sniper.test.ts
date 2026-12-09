import { describe, expect, it } from 'vitest';
import { EdgeSide, fireAgeMs, pickEdgeSide, pickLaserSide, SNIPER, sniperCapApplies, pickSniperMode, SniperMode, sniperTimeline } from '../../src/logic/sniper';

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
    [0, 'laser', 'top'],
    [0.3333, 'laser', 'top'],
    [0.34, 'laser', 'left'],
    [0.6666, 'laser', 'left'],
    [0.67, 'laser', 'right'],
    [0.999, 'laser', 'right'],
  ])('%d → laser / %s', (r, mode, side) => {
    expect(pickSniperMode(r)).toBe(mode);
    expect(pickEdgeSide(r)).toBe(side);
  });

  it('only ever picks the laser', () => {
    for (const r of [0, 0.2, 0.5, 0.8, 0.999]) expect(pickSniperMode(r)).toBe('laser');
  });
});

describe('pickLaserSide', () => {
  it.each<[number, EdgeSide]>([
    [0, 'top'],
    [0.2499, 'top'],
    [0.3, 'left'],
    [0.6, 'right'],
    [0.75, 'bottom'],
    [0.9, 'bottom'],
  ])('%d → %s', (r, side) => {
    expect(pickLaserSide(r)).toBe(side);
  });
});

describe('sniperCapApplies', () => {
  it('caps until the 2nd boss appears', () => {
    expect(sniperCapApplies(0, false)).toBe(true);
    expect(sniperCapApplies(0, true)).toBe(true);
    expect(sniperCapApplies(1, false)).toBe(true);
  });
  it('lifts the cap from the 2nd boss on', () => {
    expect(sniperCapApplies(1, true)).toBe(false);
    expect(sniperCapApplies(2, false)).toBe(false);
    expect(sniperCapApplies(2, true)).toBe(false);
    expect(sniperCapApplies(5, false)).toBe(false);
  });
  it('allows 3 at once', () => {
    expect(SNIPER.earlyMaxOnScreen).toBe(3);
  });
  it('allows 4 at once after the 2nd boss', () => {
    expect(SNIPER.lateMaxOnScreen).toBe(4);
  });
});
