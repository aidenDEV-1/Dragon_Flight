import { describe, expect, it } from 'vitest';
import { createHealth } from '../../src/logic/playerHealth';
import { applyPowerup, nextBonusDelayMs, pickPowerupKind, POWERUP_WEIGHTS, PowerupKind, shouldDropPowerup } from '../../src/logic/powerups';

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
    const first = applyPowerup(target(24), 'power', 1000);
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

describe('nextBonusDelayMs', () => {
  it('waits 15-20s normally', () => {
    expect(nextBonusDelayMs(0, false)).toBe(15000);
    expect(nextBonusDelayMs(0.999, false)).toBe(19995);
  });
  it('waits 8-12s while a boss lives', () => {
    expect(nextBonusDelayMs(0, true)).toBe(8000);
    expect(nextBonusDelayMs(0.5, true)).toBe(10000);
  });
});
