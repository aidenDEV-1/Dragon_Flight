import { describe, expect, it } from 'vitest';
import { ultFlameFrame } from '../../src/logic/effects';
import { HIT_SPARK, muzzleFlashFrame, muzzleFlashWidthPx, ultWaveRings, bossIntroFrame } from '../../src/logic/effects';

describe('muzzleFlashWidthPx', () => {
  it('covers every line', () => {
    expect(muzzleFlashWidthPx(1)).toBe(22);
    expect(muzzleFlashWidthPx(2)).toBe(32);
    expect(muzzleFlashWidthPx(5)).toBe(62);
    expect(muzzleFlashWidthPx(5, 16)).toBe(86);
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
    expect(first.radius).toBeCloseTo(795); // 0.75 x 1060
    expect(first.lineWidth).toBeCloseTo(9);
    expect(first.alpha).toBeCloseTo(0.45);
    for (let t = 0; t < 1140; t += 37) for (const r of ultWaveRings(t)) expect(r.radius).toBeLessThanOrEqual(1060);
  });
});

describe('bossIntroFrame', () => {
  it('is null outside the intro', () => {
    expect(bossIntroFrame(-1)).toBeNull();
    expect(bossIntroFrame(900)).toBeNull();
    expect(bossIntroFrame(Number.NaN)).toBeNull();
    expect(bossIntroFrame(100, 0)).toBeNull();
  });

  it('fades in, slides the stripes and blinks the text', () => {
    expect(bossIntroFrame(0)).toEqual({ overlayAlpha: 0, stripe: 0, textAlpha: 0 });
    const f200 = bossIntroFrame(200)!;
    expect(f200.stripe).toBe(1);
    expect(f200.overlayAlpha).toBeCloseTo(0.45);
    expect(f200.textAlpha).toBeCloseTo(0.25);
    expect(bossIntroFrame(300)!.textAlpha).toBeCloseTo(1);
    expect(bossIntroFrame(700)!.textAlpha).toBeCloseTo(1);
  });

  it('fades out at the end', () => {
    expect(bossIntroFrame(825)!.overlayAlpha).toBeCloseTo(0.225);
  });
});

describe('ultWaveRings (final)', () => {
  it('uses five golden rings', () => {
    const rings = ultWaveRings(400, true);
    expect(rings).toHaveLength(5);
    expect(rings[4].color).toBe(0xffb300);
    expect(ultWaveRings(0, true)[0].color).toBe(0xffffff);
  });
});

describe('ultFlameFrame', () => {
  it('is null outside the 0.9s window', () => {
    expect(ultFlameFrame(-1)).toBeNull();
    expect(ultFlameFrame(900)).toBeNull();
    expect(ultFlameFrame(Number.NaN)).toBeNull();
  });

  it('starts small at the ship and rises while fading', () => {
    expect(ultFlameFrame(0)).toEqual({ dy: -0, scale: 0.45, alpha: 1 });
    const f = ultFlameFrame(450)!;
    expect(f.dy).toBeCloseTo(-525);
    expect(f.scale).toBeCloseTo(0.8625);
    expect(f.alpha).toBeCloseTo(0.5);
  });
});
