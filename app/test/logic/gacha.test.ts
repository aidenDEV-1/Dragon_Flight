import { describe, expect, it } from 'vitest';
import { COIN_BANK_KEY } from '../../src/logic/coinBank';
import { drawGacha, GACHA, pullGacha } from '../../src/logic/gacha';
import { loadInventory, SHOP_KEY } from '../../src/logic/shop';
import { loadSkins, SKIN_IDS, SKINS_KEY } from '../../src/logic/skins';

const memStorage = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};
// not the exact edges (0.3 * 100 === 30.000000000000004): just inside each band
const seq = (...xs: number[]) => () => xs.shift() ?? 0;

describe('gacha', () => {
  it('costs 500 and weighs miss 30 / shield 35 / ult 20 / dragon 15', () => {
    const w = GACHA.weights;
    expect(GACHA.price).toBe(500);
    expect(w).toEqual({ miss: 30, shield: 35, ult: 20, dragon: 15 });
    expect(w.miss + w.shield + w.ult + w.dragon).toBe(100);
  });

  it('draws each prize band; a dragon is one of all six', () => {
    expect(drawGacha(seq(0))).toEqual({ kind: 'miss' });
    expect(drawGacha(seq(0.2999))).toEqual({ kind: 'miss' });
    expect(drawGacha(seq(0.3001))).toEqual({ kind: 'shield' });
    expect(drawGacha(seq(0.6499))).toEqual({ kind: 'shield' });
    expect(drawGacha(seq(0.6501))).toEqual({ kind: 'ult' });
    expect(drawGacha(seq(0.8499))).toEqual({ kind: 'ult' });
    expect(drawGacha(seq(0.8501, 0))).toEqual({ kind: 'dragon', skin: 'violet' });
    expect(drawGacha(seq(0.8501, 0.2))).toEqual({ kind: 'dragon', skin: 'jade' });
    expect(drawGacha(seq(0.8501, 0.99))).toEqual({ kind: 'dragon', skin: 'obsidian' });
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
    const dragons = SKIN_IDS.reduce((a, k) => a + (tally[k] ?? 0), 0);
    expect(Math.abs(tally.miss / n - 0.3)).toBeLessThan(0.01);
    expect(Math.abs(tally.shield / n - 0.35)).toBeLessThan(0.01);
    expect(Math.abs(tally.ult / n - 0.2)).toBeLessThan(0.01);
    expect(Math.abs(dragons / n - 0.15)).toBeLessThan(0.01);
    for (const k of SKIN_IDS) expect(Math.abs((tally[k] ?? 0) / n - 0.025)).toBeLessThan(0.004);
  });

  it('refuses without 500 coins and changes nothing', () => {
    const s = memStorage({ [COIN_BANK_KEY]: '499' });
    expect(pullGacha(seq(0.5), s)).toEqual({ ok: false, reason: 'coins', coins: 499 });
    expect(s.m.get(COIN_BANK_KEY)).toBe('499');
    expect(s.m.has(SHOP_KEY)).toBe(false);
  });

  it('pays and stacks shields', () => {
    const s = memStorage({ [COIN_BANK_KEY]: '1000' });
    expect(pullGacha(seq(0.5), s)).toEqual({ ok: true, prize: { kind: 'shield' }, coins: 500, dragon: null });
    expect(loadInventory(s).shield).toBe(1);
    pullGacha(seq(0.5), s);
    expect(loadInventory(s).shield).toBe(2);
  });

  it('a new dragon', () => {
    const s = memStorage({ [COIN_BANK_KEY]: '1000' });
    expect(pullGacha(seq(0.9, 0.5), s)).toEqual({ ok: true, prize: { kind: 'dragon', skin: 'ember' }, coins: 500, dragon: { copies: 1, stage: 1, evolved: false, isNew: true } });
    expect(loadSkins(s).pulls.ember).toBe(1);
  });

  it('a third copy evolves to stage II', () => {
    const s = memStorage({ [COIN_BANK_KEY]: '500', [SKINS_KEY]: '{"pulls":{"jade":2}}' });
    expect(pullGacha(seq(0.9, 0.2), s)).toMatchObject({ ok: true, dragon: { copies: 3, stage: 2, evolved: true, isNew: false } });
  });

  it('violet counts its free copy', () => {
    const s = memStorage({ [COIN_BANK_KEY]: '500' });
    expect(pullGacha(seq(0.9, 0), s)).toMatchObject({ ok: true, dragon: { copies: 2, stage: 1, evolved: false, isNew: false } });
  });
});
