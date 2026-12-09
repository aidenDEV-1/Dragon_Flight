import { describe, expect, it } from 'vitest';
import { METEOR, meteorsActive, meteorX, nextMeteorDelayMs } from '../../src/logic/meteor';

describe('meteor', () => {
  it('starts after the 2nd boss and pauses during boss fights', () => {
    expect(meteorsActive(0, false)).toBe(false);
    expect(meteorsActive(1, false)).toBe(false);
    expect(meteorsActive(1, true)).toBe(false); // the 2nd boss fight
    expect(meteorsActive(2, false)).toBe(true);
    expect(meteorsActive(2, true)).toBe(false); // the 3rd boss fight
  });

  it('comes every 3.5-6s', () => {
    expect(nextMeteorDelayMs(0)).toBe(3500);
    expect(nextMeteorDelayMs(0.5)).toBe(4750);
    expect(nextMeteorDelayMs(0.999)).toBeLessThan(6000);
  });

  it('keeps the column off the edges', () => {
    expect(meteorX(0, 720)).toBe(METEOR.edgeMarginPx);
    expect(meteorX(0.999, 720)).toBeLessThan(720 - METEOR.edgeMarginPx);
  });

  it('falls slower than a normal bullet', () => {
    expect(METEOR.speed).toBeLessThan(250);
    expect(METEOR.telegraphMs).toBeGreaterThanOrEqual(600);
  });
});
