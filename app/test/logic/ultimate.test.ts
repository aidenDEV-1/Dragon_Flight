import { describe, expect, it } from 'vitest';
import { canUseUlt, chargeByTime, chargeUlt, ultInvincibleUntil } from '../../src/logic/ultimate';

describe('ultimate gauge', () => {
  it('clamps charges to [0, 100]', () => {
    expect(chargeUlt(99, 5)).toBe(100);
    expect(chargeUlt(0, -3)).toBe(0);
    expect(chargeUlt(NaN, 2)).toBe(2);
  });

  it('charges 1% per second', () => {
    expect(chargeByTime(0, 1000)).toBe(1);
    expect(chargeByTime(50, 100_000)).toBe(100);
  });

  it('is usable only when full', () => {
    expect(canUseUlt(99.99)).toBe(false);
    expect(canUseUlt(100)).toBe(true);
  });

  it('never shortens existing invincibility', () => {
    expect(ultInvincibleUntil(5000, 1000)).toBe(5000);
    expect(ultInvincibleUntil(0, 1000)).toBe(2500);
  });
});
