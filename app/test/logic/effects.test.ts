import { describe, expect, it } from 'vitest';
import { HIT_SPARK, muzzleFlashFrame, muzzleFlashWidthPx, ultWaveRings } from '../../src/logic/effects';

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

describe('ultWaveRings', () => {
  it('is empty before, after and for bad input', () => {
    expect(ultWaveRings(-1)).toEqual([]);
    expect(ultWaveRings(Infinity)).toEqual([]);
    expect(ultWaveRings(Number.NaN)).toEqual([]);
    expect(ultWaveRings(1140)).toEqual([]);
  });

  it('starts with one white ring at the ship', () => {
    expect(ultWaveRings(0)).toEqual([{ radius: 0, lineWidth: 14, alpha: 0.9, color: 0xffffff }]);
  });

  it('has three rings, the oldest largest', () => {
    const rings = ultWaveRings(300);
    expect(rings).toHaveLength(3);
    expect(rings[0].radius).toBeGreaterThan(rings[1].radius);
    expect(rings[1].radius).toBeGreaterThan(rings[2].radius);
  });

  it('eases out and fades', () => {
    const [first] = ultWaveRings(450);
    expect(first.radius).toBeCloseTo(712.5);
    expect(first.lineWidth).toBeCloseTo(9);
    expect(first.alpha).toBeCloseTo(0.45);
    for (let t = 0; t < 1140; t += 37) for (const r of ultWaveRings(t)) expect(r.radius).toBeLessThanOrEqual(950);
  });
});
