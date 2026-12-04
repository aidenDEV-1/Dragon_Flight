import { describe, expect, it } from 'vitest';
import { HIT_SPARK, muzzleFlashFrame, muzzleFlashWidthPx } from '../../src/logic/effects';

describe('muzzleFlashWidthPx', () => {
  it('covers every line', () => {
    expect(muzzleFlashWidthPx(1)).toBe(22);
    expect(muzzleFlashWidthPx(2)).toBe(32);
    expect(muzzleFlashWidthPx(5)).toBe(62);
  });

  it('treats bad input as one line', () => {
    expect(muzzleFlashWidthPx(0)).toBe(22);
    expect(muzzleFlashWidthPx(Number.NaN)).toBe(22);
  });
});

describe('muzzleFlashFrame', () => {
  it('starts bright and short', () => {
    expect(muzzleFlashFrame(0)).toEqual({ alpha: 0.9, scaleY: 0.6 });
  });

  it('fades and stretches halfway', () => {
    const f = muzzleFlashFrame(37.5)!;
    expect(f.alpha).toBeCloseTo(0.45);
    expect(f.scaleY).toBeCloseTo(0.85);
  });

  it('is hidden outside the 75ms window', () => {
    expect(muzzleFlashFrame(75)).toBeNull();
    expect(muzzleFlashFrame(-1)).toBeNull();
    expect(muzzleFlashFrame(Infinity)).toBeNull();
  });
});

describe('HIT_SPARK', () => {
  it('stays faint and points upward', () => {
    expect(HIT_SPARK.count).toBe(3);
    expect(HIT_SPARK.angleMin).toBeGreaterThan(180);
    expect(HIT_SPARK.angleMax).toBeGreaterThan(HIT_SPARK.angleMin);
    expect(HIT_SPARK.angleMax).toBeLessThan(360);
    expect(HIT_SPARK.lifespanMaxMs).toBeLessThanOrEqual(200);
    expect(HIT_SPARK.maxAlive).toBeGreaterThanOrEqual(HIT_SPARK.count);
  });
});
