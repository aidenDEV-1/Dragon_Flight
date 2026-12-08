import { describe, expect, it } from 'vitest';
import { createDash, DASH, DASH_SPEED, DASH_SPEED_X, dashCooldownRatio, dashDirection, isDashing, tryStartDash } from '../../src/logic/dash';

describe('dashDirection', () => {
  it('is null without input', () => {
    expect(dashDirection(0, 0)).toBeNull();
  });
  it('normalizes 8 directions', () => {
    expect(dashDirection(1, 0)).toEqual({ x: 1, y: 0 });
    const d = dashDirection(1, -1)!;
    expect(Math.hypot(d.x, d.y)).toBeCloseTo(1);
    expect(d.x).toBeGreaterThan(0);
    expect(d.y).toBeLessThan(0);
  });
});

describe('tryStartDash', () => {
  it('starts when ready with a direction', () => {
    const s = tryStartDash(createDash(), 0, -1, 1000);
    expect(s.activeUntilMs).toBe(1000 + DASH.durationMs);
    expect(s.readyAtMs).toBe(1000 + DASH.cooldownMs);
    expect(s.dirY).toBe(-1);
    expect(s.bumped).toBe(false);
  });
  it('keeps the same state during the cooldown', () => {
    const s = tryStartDash(createDash(), 1, 0, 1000);
    expect(tryStartDash(s, 1, 0, 3999)).toBe(s);
    expect(tryStartDash(s, 1, 0, 4000)).not.toBe(s);
  });
  it('does not spend the cooldown without input', () => {
    const s = createDash();
    expect(tryStartDash(s, 0, 0, 1000)).toBe(s);
  });
});

describe('isDashing / dashCooldownRatio', () => {
  const s = tryStartDash(createDash(), 1, 0, 1000);
  it('dashes for exactly 100ms', () => {
    expect(isDashing(s, 1099)).toBe(true);
    expect(isDashing(s, 1100)).toBe(false);
  });
  it('fills the cooldown ratio from 0 to 1', () => {
    expect(dashCooldownRatio(s, 1000)).toBe(0);
    expect(dashCooldownRatio(s, 2500)).toBeCloseTo(0.5);
    expect(dashCooldownRatio(s, 4000)).toBe(1);
    expect(dashCooldownRatio(createDash(), 0)).toBe(1);
  });
});

describe('dash speed', () => {
  it('goes 1.5x farther sideways (180px vs 120px in 0.1s)', () => {
    expect(DASH_SPEED_X).toBe(1800);
    expect(DASH_SPEED).toBe(1200);
  });
});
