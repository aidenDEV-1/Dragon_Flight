import { describe, expect, it } from 'vitest';
import { fireIntervalMs, getWeaponSpec, MAX_POWER_LEVEL, nextPowerLevel } from '../../src/logic/weapon';

const angles = (lv: number) => getWeaponSpec(lv).shots.map((s) => s.angleDeg);

describe('getWeaponSpec', () => {
  it('has the expected bullet count for every level', () => {
    const counts = Array.from({ length: 20 }, (_, i) => getWeaponSpec(i + 1).shots.length);
    expect(counts).toEqual([1, 2, 3, 4, 5, 2, 4, 6, 8, 10, 5, 6, 7, 8, 9, 10, 12, 14, 16, 18]);
  });

  it('builds the narrow single row (Lv1-5)', () => {
    expect(angles(5)).toEqual([-12, -6, 0, 6, 12]);
  });

  it('builds two rows (Lv6-10)', () => {
    expect(new Set(getWeaponSpec(7).shots.map((s) => s.offsetX))).toEqual(new Set([-10, 10]));
  });

  it('builds a 60° fan (Lv11-15)', () => {
    expect(angles(11)).toEqual([-30, -15, 0, 15, 30]);
    expect(Math.min(...angles(15))).toBeCloseTo(-30);
    expect(Math.max(...angles(15))).toBeCloseTo(30);
  });

  it('builds a double fan (Lv16-20)', () => {
    const spec = getWeaponSpec(20);
    expect(spec.shots).toHaveLength(18);
    expect(new Set(spec.shots.map((s) => s.offsetX))).toEqual(new Set([-10, 10]));
  });

  it('shortens the interval from 250ms to 140ms', () => {
    expect(getWeaponSpec(1).intervalMs).toBe(250);
    expect(getWeaponSpec(20).intervalMs).toBe(140);
    for (let lv = 2; lv <= MAX_POWER_LEVEL; lv += 1) {
      expect(getWeaponSpec(lv).intervalMs).toBeLessThanOrEqual(getWeaponSpec(lv - 1).intervalMs);
    }
  });

  it('clamps invalid levels', () => {
    expect(getWeaponSpec(0)).toBe(getWeaponSpec(1));
    expect(getWeaponSpec(NaN)).toBe(getWeaponSpec(1));
    expect(getWeaponSpec(99)).toBe(getWeaponSpec(20));
  });

  it('memoizes specs per level', () => {
    expect(getWeaponSpec(3)).toBe(getWeaponSpec(3));
  });
});

describe('nextPowerLevel / fireIntervalMs', () => {
  it('increments up to 20', () => {
    expect(nextPowerLevel(1)).toBe(2);
    expect(nextPowerLevel(20)).toBe(20);
  });

  it('speeds up while rapid fire is active', () => {
    expect(fireIntervalMs(20, false)).toBe(140);
    expect(fireIntervalMs(20, true)).toBe(84);
  });
});
