import { describe, expect, it } from 'vitest';
import { createHealth } from '../../src/logic/playerHealth';
import { MAX_POWER_LEVEL } from '../../src/logic/weapon';
import { applyPowerup, MAX_LEVEL_WEIGHTS, nextBonusDelayMs, pickPowerupKind, POWERUP_WEIGHTS, PowerupKind, RICH_DROP, shouldDropPowerup, shouldForceUltDrop, ULT_GUARANTEE } from '../../src/logic/powerups';

const target = (powerLevel = 1, hp = 3) => ({
  powerLevel,
  rapidFireUntilMs: 0,
  health: { ...createHealth(), hp },
  ultCharges: 0,
});

describe('drops', () => {
  it.each<[number, PowerupKind]>([
    [0, 'power'],
    [0.58, 'power'],
    [0.585, 'shield'],
    [0.728, 'shield'],
    [0.7285, 'heal'],
    [0.97, 'heal'],
    [0.971, 'ult'],
    [0.999, 'ult'],
  ])('pickPowerupKind(%d) = %s', (r, kind) => {
    expect(pickPowerupKind(r)).toBe(kind);
  });

  it('keeps the ULT item rare (about 1 in 30)', () => {
    const w = POWERUP_WEIGHTS;
    const total = w.power + w.shield + w.heal + w.ult;
    expect(w.ult / total).toBeCloseTo(3 / 103, 6);
    expect(w.ult / total).toBeLessThan(0.04);
  });

  it('drops heal more often than shield', () => {
    expect(POWERUP_WEIGHTS.heal).toBeGreaterThan(POWERUP_WEIGHTS.shield);
  });

  it('drops below 12%', () => {
    expect(shouldDropPowerup(0.119)).toBe(true);
    expect(shouldDropPowerup(0.12)).toBe(false);
  });
  it('drops 15% from pressure 4.0', () => {
    expect(shouldDropPowerup(0.149, 4.0)).toBe(true);
    expect(shouldDropPowerup(0.151, 4.0)).toBe(false);
    expect(shouldDropPowerup(0.13, 3.99)).toBe(false);
    expect(RICH_DROP.pressure).toBe(4.0);
  });
});

describe('applyPowerup', () => {
  it('raises the weapon level', () => {
    const r = applyPowerup(target(20), 'power', 1000);
    expect(r.powerLevel).toBe(21);
    expect(r.message).toBe('POWER UP!');
    expect(r.ultCharges).toBe(0);
  });

  it('stores one ultimate charge per ULT item', () => {
    const r = applyPowerup({ ...target(), ultCharges: 2 }, 'ult', 0);
    expect(r.ultCharges).toBe(3);
    expect(r.message).toBe('ULT +1');
    expect(r.powerLevel).toBe(1);
  });

  it('starts rapid fire at max level and overwrites the remaining time', () => {
    const first = applyPowerup(target(MAX_POWER_LEVEL), 'power', 1000);
    expect(first.rapidFireUntilMs).toBe(6000);
    expect(first.message).toBe('RAPID FIRE!');
    const second = applyPowerup(first, 'power', 3000);
    expect(second.rapidFireUntilMs).toBe(8000);
  });

  it('sets the shield', () => {
    expect(applyPowerup(target(), 'shield', 0).health.shield).toBe(true);
  });

  it('heals up to the max', () => {
    const r = applyPowerup(target(1, 2), 'heal', 0);
    expect(r.health.hp).toBe(3);
    expect(r.message).toBe('HP +1');
    expect(applyPowerup(target(1, 3), 'heal', 0).message).toBe('HP FULL');
  });

  it('does not mutate the input', () => {
    const t = target(1, 2);
    const snapshot = structuredClone(t);
    applyPowerup(t, 'heal', 0);
    applyPowerup(t, 'shield', 0);
    expect(t).toEqual(snapshot);
  });
});

describe('shouldForceUltDrop', () => {
  it('drops one ULT 20s after the 1st kill if none has dropped', () => {
    expect(ULT_GUARANTEE.afterFirstKillMs).toBe(20000);
    expect(shouldForceUltDrop(1, false, 20000, false)).toBe(true);
    expect(shouldForceUltDrop(1, false, 19999, false)).toBe(false);
    expect(shouldForceUltDrop(1, false, 30000, true)).toBe(false); // already dropped
    expect(shouldForceUltDrop(0, false, Infinity, false)).toBe(false); // before the 1st kill
    expect(shouldForceUltDrop(1, true, 30000, false)).toBe(false); // the 2nd boss is here
    expect(shouldForceUltDrop(2, false, 30000, false)).toBe(false); // after the 2nd boss
  });
});

describe('nextBonusDelayMs', () => {
  it('shortens bonus delays ×0.8 from pressure 4.0', () => {
    expect(nextBonusDelayMs(0, false, 4.0)).toBe(12000);
    expect(nextBonusDelayMs(0.999, false, 4.5)).toBe(15996);
    expect(nextBonusDelayMs(0, true, 4.0)).toBe(6400);
    expect(nextBonusDelayMs(0.5, true, 4.0)).toBe(8000);
    expect(nextBonusDelayMs(0, false, 3.9)).toBe(15000);
  });
  it('waits 15-20s normally', () => {
    expect(nextBonusDelayMs(0, false)).toBe(15000);
    expect(nextBonusDelayMs(0.999, false)).toBe(19995);
  });
  it('waits 8-12s while a boss lives', () => {
    expect(nextBonusDelayMs(0, true)).toBe(8000);
    expect(nextBonusDelayMs(0.5, true)).toBe(10000);
  });

it.each<[number, PowerupKind]>([
  [0.345, 'power'], [0.355, 'shield'], [0.575, 'shield'], [0.585, 'heal'], [0.945, 'heal'], [0.955, 'ult'],
])('at max level pickPowerupKind(%d) = %s', (r, kind) => {
  expect(pickPowerupKind(r, true)).toBe(kind);
});

it('max level: P is 35%, the rest keep roughly the 15:25:3 ratio', () => {
  const w = MAX_LEVEL_WEIGHTS;
  expect(w.power + w.shield + w.heal + w.ult).toBe(100);
  expect(w.power).toBe(35);
  expect(w.heal / w.shield).toBeCloseTo(25 / 15, 0);
  expect(w.ult).toBeGreaterThan(POWERUP_WEIGHTS.ult);
});
});
