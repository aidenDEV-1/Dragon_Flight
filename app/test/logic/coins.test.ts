import { describe, expect, it } from 'vitest';
import { COIN, coinMagnetVelocity, coinsForKill } from '../../src/logic/coins';
import { COIN_BANK_KEY, depositCoins, loadCoinBank, spendCoins } from '../../src/logic/coinBank';

describe('coinsForKill', () => {
  it('normal drops one coin 30% of the time', () => {
    expect(coinsForKill('normal', 0.29)).toBe(1);
    expect(coinsForKill('normal', 0.3)).toBe(0);
  });
  it('elites drop two, snipers none', () => {
    expect(coinsForKill('charger', 0.99)).toBe(2);
    expect(coinsForKill('defender', 0.99)).toBe(2);
    expect(coinsForKill('sniper', 0)).toBe(0);
    expect(coinsForKill('drone', 0.99)).toBe(1);
  });
});

describe('coinMagnetVelocity', () => {
  const player = { x: 100, y: 100 };
  it('pulls coins within the radius toward the player', () => {
    const v = coinMagnetVelocity({ x: 100, y: 41 }, player)!;
    expect(v.vx).toBeCloseTo(0);
    expect(v.vy).toBeCloseTo(COIN.magnetSpeed);
  });
  it('ignores coins outside the radius unless forced', () => {
    expect(coinMagnetVelocity({ x: 100, y: 39 }, player)).toBeNull();
    expect(coinMagnetVelocity({ x: 100, y: 0 }, player, true)).not.toBeNull();
  });
  it('never returns NaN at zero distance', () => {
    expect(coinMagnetVelocity(player, player)).toEqual({ vx: 0, vy: 0 });
  });
});

const memStorage = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};

describe('coin bank', () => {
  it('spends only when the bank holds enough', () => {
    const s = memStorage({ [COIN_BANK_KEY]: '60' });
    expect(spendCoins(50, s)).toEqual({ ok: true, total: 10 });
    expect(spendCoins(50, s)).toEqual({ ok: false, total: 10 });
    expect(spendCoins(-1, s)).toEqual({ ok: false, total: 10 });
    expect(s.m.get(COIN_BANK_KEY)).toBe('10');
  });
  it('starts at 0 and accumulates', () => {
    const s = memStorage();
    expect(loadCoinBank(s)).toBe(0);
    expect(depositCoins(5, s)).toBe(5);
    expect(depositCoins(3, s)).toBe(8);
    expect(s.m.get(COIN_BANK_KEY)).toBe('8');
  });
  it('treats broken values as 0', () => {
    expect(loadCoinBank(memStorage({ [COIN_BANK_KEY]: '{oops' }))).toBe(0);
    expect(loadCoinBank(memStorage({ [COIN_BANK_KEY]: '-4' }))).toBe(0);
    expect(loadCoinBank(memStorage({ [COIN_BANK_KEY]: '"7"' }))).toBe(0);
  });
  it('ignores zero / invalid deposits', () => {
    const s = memStorage({ [COIN_BANK_KEY]: '4' });
    expect(depositCoins(0, s)).toBe(4);
    expect(depositCoins(-2, s)).toBe(4);
    expect(depositCoins(1.5, s)).toBe(4);
  });
  it('survives failing or missing storage', () => {
    const failing = { getItem: () => '2', setItem: () => { throw new Error('quota'); } };
    expect(depositCoins(3, failing)).toBe(5);
    expect(loadCoinBank(null)).toBe(0);
    expect(depositCoins(3, null)).toBe(3);
  });
});
