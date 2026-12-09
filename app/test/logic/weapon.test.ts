import { describe, expect, it } from 'vitest';
import { FAST_FIRE_INTERVAL_FACTOR, FAST_FIRE_LEVEL, fireIntervalMs, getWeaponSpec, LATE_DAMAGE_STEP, MAX_POWER_LEVEL, nextPowerLevel } from '../../src/logic/weapon';

const offsets = (lv: number) => getWeaponSpec(lv).shots.map((s) => s.offsetX);

describe('getWeaponSpec', () => {
  it('has the expected line count for every level', () => {
    const counts = Array.from({ length: 21 }, (_, i) => getWeaponSpec(i + 1).shots.length);
    expect(counts).toEqual([1, 2, 3, 3, 3, 5, 5, 5, 3, 3, 4, 4, 5, 5, 5, 5, 4, 5, 5, 5, 5]);
  });

  it('Lv17 four dragon capsules span as wide as Lv16 five lines', () => {
    const width = (lv: number, lineWidth: number) => {
      const o = offsets(lv);
      return o[o.length - 1] - o[0] + lineWidth;
    };
    expect(width(17, 25)).toBe(width(16, 20)); // 100
  });

  it('spaces capsules 10px and violet lines 20px apart, symmetric around the ship', () => {
    expect(offsets(3)).toEqual([-10, 0, 10]);
    expect(offsets(2)).toEqual([-5, 5]);
    expect(offsets(1)).toEqual([0]);
    expect(offsets(9)).toEqual([-20, 0, 20]);
    expect(offsets(11)).toEqual([-30, -10, 10, 30]);
    expect(offsets(13)).toEqual([-40, -20, 0, 20, 40]);
    expect(offsets(17)).toEqual([-37.5, -12.5, 12.5, 37.5]); // 4 lines as wide as Lv16's 5
    expect(offsets(18)).toEqual([-42, -21, 0, 21, 42]);
    expect(offsets(21)).toEqual([-44, -22, 0, 22, 44]);
    expect(getWeaponSpec(22, 'pet').shots.map((s) => s.offsetX)).toEqual([-44, -22, 0, 22, 44]);
    expect(getWeaponSpec(22, 'beam').shots.map((s) => s.offsetX)).toEqual([-8, 8]);
    for (let lv = 1; lv <= MAX_POWER_LEVEL; lv += 1) {
      expect(offsets(lv).reduce((a, b) => a + b, 0)).toBeCloseTo(0);
    }
  });

  it.each([
    [1, 'bolt4'],
    [4, 'bolt4'],
    [5, 'bolt4'],
    [6, 'bolt5'],
    [7, 'bolt6'],
    [8, 'bolt7'],
    [9, 'crescent'],
    [10, 'crescent'],
    [11, 'crescentAmber'],
    [12, 'crescentAmber'],
    [13, 'crescentOrange'],
    [14, 'crescentEmber'],
    [15, 'crescentBlaze'],
    [16, 'crescentInferno'],
    [17, 'dragon17'],
    [18, 'dragon18'],
    [19, 'dragon19'],
    [20, 'dragon20'],
    [21, 'dragon21'],
  ])('Lv%i looks like %s', (lv, look) => {
    expect(getWeaponSpec(lv).look).toBe(look);
  });

  it.each([
    [3, 1],
    [4, 1.4],
    [5, 1.7],
    [7, 1.4],
    [6, 1.2],
    [8, 1.6],
    [9, 3],
    [10, 3.2],
    [11, 3.2],
    [12, 3.4],
    [13, 3.4],
    [14, 3.5],
    [16, 4.5],
    [17, 5.9],
    [19, 5.1],
    [21, 5.5],
  ])('Lv%i deals %d per bullet', (lv, dmg) => {
    expect(getWeaponSpec(lv).damage).toBe(dmg);
  });

  it('puts green leaves around the center capsule at Lv4-8', () => {
    const leaves = (lv: number) => getWeaponSpec(lv).shots.filter((s) => s.look === 'leaf').map((s) => s.offsetX);
    expect(leaves(3)).toEqual([]);
    expect(leaves(4)).toEqual([-7, 7]);
    expect(leaves(5)).toEqual([-7, 7]);
    expect(leaves(6)).toEqual([-7, 7, -19, 19]);
    expect(leaves(8)).toEqual([-7, 7, -19, 19]);
    expect(leaves(9)).toEqual([]);
    expect(getWeaponSpec(6).shots[0]).toEqual({ offsetX: 0 }); // center capsule uses the spec look
  });

  it('never loses firepower when leveling up', () => {
    const power = (lv: number) => getWeaponSpec(lv).shots.length * getWeaponSpec(lv).damage;
    for (let lv = 2; lv <= MAX_POWER_LEVEL; lv += 1) expect(power(lv)).toBeGreaterThanOrEqual(power(lv - 1));
  });

  it('pierces from Lv9 (crescents)', () => {
    expect(getWeaponSpec(8).pierce).toBe(false);
    expect(getWeaponSpec(9).pierce).toBe(true);
    expect(getWeaponSpec(21).pierce).toBe(true);
  });

  it('has no pet before the Lv22 pet evolution', () => {
    for (let lv = 1; lv <= 21; lv += 1) expect(getWeaponSpec(lv).petShots).toBe(0);
    expect(getWeaponSpec(22, 'pet').petShots).toBe(5);
    expect(getWeaponSpec(24, 'pet').petShots).toBe(5);
    expect(getWeaponSpec(22, 'beam').petShots).toBe(0);
    expect(getWeaponSpec(24, 'ult').petShots).toBe(0);
  });

  it('shortens the interval from 250ms to 119ms (x0.85 from Lv13)', () => {
    expect(getWeaponSpec(1).intervalMs).toBe(250);
    expect(getWeaponSpec(12).intervalMs).toBe(190);
    expect(getWeaponSpec(13).intervalMs).toBe(156);
    expect(getWeaponSpec(21).intervalMs).toBe(119);
    expect(FAST_FIRE_LEVEL).toBe(13);
    expect(FAST_FIRE_INTERVAL_FACTOR).toBe(0.85);
    for (let lv = 2; lv <= MAX_POWER_LEVEL; lv += 1) {
      expect(getWeaponSpec(lv).intervalMs).toBeLessThanOrEqual(getWeaponSpec(lv - 1).intervalMs);
    }
  });

  it('clamps invalid levels', () => {
    expect(getWeaponSpec(0)).toBe(getWeaponSpec(1));
    expect(getWeaponSpec(NaN)).toBe(getWeaponSpec(1));
    expect(getWeaponSpec(99)).toBe(getWeaponSpec(32));
  });

  it('Lv25-32 keep the Lv24 weapon of each evolution with +4% damage per level (provisional)', () => {
    expect(MAX_POWER_LEVEL).toBe(32);
    expect(LATE_DAMAGE_STEP).toBe(0.04);
    for (const evo of ['pet', 'beam', 'ult'] as const) {
      const top = getWeaponSpec(24, evo);
      for (let lv = 25; lv <= 32; lv += 1) {
        const s = getWeaponSpec(lv, evo);
        expect(s.shots).toEqual(top.shots);
        expect(s.look).toBe(top.look);
        expect(s.petShots).toBe(top.petShots);
        expect(s.pet2Shots).toBe(top.pet2Shots);
        expect(s.speed).toBe(top.speed);
        expect(s.damage).toBeCloseTo(top.damage * (1 + 0.04 * (lv - 24)), 2);
      }
    }
  });

  it('memoizes specs per level', () => {
    expect(getWeaponSpec(3)).toBe(getWeaponSpec(3));
  });
});

describe('nextPowerLevel / fireIntervalMs', () => {
  it('increments up to 32', () => {
    expect(nextPowerLevel(1)).toBe(2);
    expect(nextPowerLevel(21)).toBe(22);
    expect(nextPowerLevel(24)).toBe(25);
    expect(nextPowerLevel(32)).toBe(32);
  });

  it('speeds up while rapid fire is active', () => {
    expect(fireIntervalMs(21, false)).toBe(119);
    expect(fireIntervalMs(21, true)).toBe(71);
  });
});

describe('Lv22-24 evolutions', () => {
  it('beam: two fast piercing beams that thicken', () => {
    const s = getWeaponSpec(23, 'beam');
    expect(s.look).toBe('beam11');
    expect(s.shots.map((x) => x.offsetX)).toEqual([-8, 8]);
    expect(s.damage).toBe(19.25);
    expect(s.pierce).toBe(true);
    expect(s.speed).toBe(900);
  });

  it('pet: second pet shots 3/4/5, none for other branches', () => {
    expect(getWeaponSpec(22, 'pet').pet2Shots).toBe(3);
    expect(getWeaponSpec(24, 'pet').pet2Shots).toBe(5);
    expect(getWeaponSpec(24, 'beam').pet2Shots).toBe(0);
  });

  it('ult keeps the Lv21 weapon', () => {
    const a = getWeaponSpec(24, 'ult');
    const b = getWeaponSpec(21);
    expect(a.look).toBe(b.look);
    expect(a.damage).toBe(b.damage);
    expect(a.intervalMs).toBe(119);
  });

  it('caches each evolution separately', () => {
    expect(getWeaponSpec(22, 'beam')).not.toBe(getWeaponSpec(22, 'pet'));
  });

  it('beam firepower is 1.2x / 1.4x / 1.6x of Lv21', () => {
    const base = getWeaponSpec(21).shots.length * getWeaponSpec(21).damage;
    [22, 23, 24].forEach((lv, i) => {
      const s = getWeaponSpec(lv, 'beam');
      expect((s.shots.length * s.damage) / base).toBeCloseTo(1.2 + 0.2 * i, 6);
    });
  });
});
