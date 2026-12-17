import { describe, expect, it } from 'vitest';
import { COIN_BANK_KEY } from '../../src/logic/coinBank';
import { drawGacha, GACHA, pullGacha } from '../../src/logic/gacha';
import { loadInventory, SHOP_KEY } from '../../src/logic/shop';
import { loadSkins } from '../../src/logic/skins';

const memStorage = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};
// not the exact edges (0.57 * 100 === 56.99999999999999): just inside each band
const seq = (...xs: number[]) => () => xs.shift() ?? 0;

describe('gacha', () => {
  it('costs 500 and weighs miss 57 / shield 25 / ult 15 / dragon 3', () => {
    const w = GACHA.weights;
    expect(GACHA.price).toBe(500);
    expect(w.miss + w.shield + w.ult + w.dragon).toBe(100);
    expect(w.dragon).toBe(3);
  });

  it('draws each prize band', () => {
    expect(drawGacha(seq(0))).toEqual({ kind: 'miss' });
    expect(drawGacha(seq(0.569))).toEqual({ kind: 'miss' });
    expect(drawGacha(seq(0.5701))).toEqual({ kind: 'shield' });
    expect(drawGacha(seq(0.819))).toEqual({ kind: 'shield' });
    expect(drawGacha(seq(0.8201))).toEqual({ kind: 'ult' });
    expect(drawGacha(seq(0.969))).toEqual({ kind: 'ult' });
    expect(drawGacha(seq(0.9701, 0))).toEqual({ kind: 'dragon', skin: 'jade' });
    expect(drawGacha(seq(0.9701, 0.99))).toEqual({ kind: 'dragon', skin: 'obsidian' });
    expect(drawGacha(seq(1, 1))).toEqual({ kind: 'dragon', skin: 'obsidian' });
  });

  it('matches the weights over many draws', () => {
    let x = 1;
    const rand = () => (x = (x * 48271) % 2147483647) / 2147483647;
    const n = 100_000;
    const tally: Record<string, number> = {};
    for (let i = 0; i < n; i++) {
      const p = drawGacha(rand);
      const k = p.kind === 'dragon' ? p.skin : p.kind;
      tally[k] = (tally[k] ?? 0) + 1;
    }
    const dragons = ['jade', 'ice', 'ember', 'pearl', 'obsidian'];
    const dragonTotal = dragons.reduce((a, k) => a + (tally[k] ?? 0), 0);
    expect(Math.abs(dragonTotal / n - 0.03)).toBeLessThan(0.005);
    expect(Math.abs(tally.miss / n - 0.57)).toBeLessThan(0.01);
    for (const k of dragons) expect(Math.abs((tally[k] ?? 0) / n - 0.006)).toBeLessThan(0.002);
  });

  it('refuses without 500 coins and changes nothing', () => {
    const s = memStorage({ [COIN_BANK_KEY]: '499' });
    expect(pullGacha(seq(0.6), s)).toEqual({ ok: false, reason: 'coins', coins: 499 });
    expect(s.m.get(COIN_BANK_KEY)).toBe('499');
    expect(s.m.has(SHOP_KEY)).toBe(false);
  });

  it('pays and stacks shields', () => {
    const s = memStorage({ [COIN_BANK_KEY]: '1000' });
    expect(pullGacha(seq(0.6), s)).toEqual({ ok: true, prize: { kind: 'shield' }, coins: 500 });
    expect(loadInventory(s).shield).toBe(1);
    expect(pullGacha(seq(0.6), s)).toMatchObject({ ok: true, coins: 0 });
    expect(loadInventory(s).shield).toBe(2);
  });

  it('pays and counts a dragon pull', () => {
    const s = memStorage({ [COIN_BANK_KEY]: '1000' });
    expect(pullGacha(seq(0.98, 0.5), s)).toEqual({ ok: true, prize: { kind: 'dragon', skin: 'ember' }, coins: 500 });
    expect(loadSkins(s).pulls.ember).toBe(1);
    expect(s.m.get(COIN_BANK_KEY)).toBe('500');
  });
});
