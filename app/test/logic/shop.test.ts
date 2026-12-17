import { describe, expect, it } from 'vitest';
import { COIN_BANK_KEY } from '../../src/logic/coinBank';
import { addItem, buyItem, loadInventory, SHOP_ITEMS, SHOP_KEY, SHOP_STACK_CAP, takeItem } from '../../src/logic/shop';

const memStorage = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};

describe('shop', () => {
  it('sells a shield for 50 and an ultimate for 150; items stack', () => {
    expect(SHOP_ITEMS.shield.price).toBe(50);
    expect(SHOP_ITEMS.ult.price).toBe(150);
    expect(SHOP_STACK_CAP).toBe(9999);
  });

  it('reads an empty or broken inventory as nothing held', () => {
    expect(loadInventory(memStorage())).toEqual({ shield: 0, ult: 0 });
    expect(loadInventory(memStorage({ [SHOP_KEY]: '{oops' }))).toEqual({ shield: 0, ult: 0 });
    expect(loadInventory(memStorage({ [SHOP_KEY]: '{"shield":-1,"ult":"1"}' }))).toEqual({ shield: 0, ult: 0 });
    expect(loadInventory(memStorage({ [SHOP_KEY]: '{"shield":5,"ult":1}' }))).toEqual({ shield: 5, ult: 1 });
    expect(loadInventory(memStorage({ [SHOP_KEY]: '{"shield":99999}' }))).toEqual({ shield: 9999, ult: 0 });
    expect(loadInventory(null)).toEqual({ shield: 0, ult: 0 });
  });

  it('buys twice: items stack', () => {
    const s = memStorage({ [COIN_BANK_KEY]: '200' });
    expect(buyItem('shield', s)).toEqual({ ok: true, coins: 150, inventory: { shield: 1, ult: 0 } });
    expect(JSON.parse(s.m.get(SHOP_KEY)!)).toEqual({ shield: 1, ult: 0 });
    expect(buyItem('shield', s)).toEqual({ ok: true, coins: 100, inventory: { shield: 2, ult: 0 } });
    expect(s.m.get(COIN_BANK_KEY)).toBe('100');
  });

  it('adds gacha prizes one at a time', () => {
    const s = memStorage();
    addItem('ult', s);
    expect(addItem('ult', s)).toEqual({ shield: 0, ult: 2 });
  });

  it('refuses when short of coins and keeps everything as is', () => {
    const s = memStorage({ [COIN_BANK_KEY]: '100' });
    expect(buyItem('ult', s)).toEqual({ ok: false, reason: 'coins', coins: 100, inventory: { shield: 0, ult: 0 } });
    expect(s.m.get(COIN_BANK_KEY)).toBe('100');
    expect(s.m.has(SHOP_KEY)).toBe(false);
  });

  it('buys an ultimate with exactly 150 coins', () => {
    const s = memStorage({ [COIN_BANK_KEY]: '150' });
    expect(buyItem('ult', s)).toMatchObject({ ok: true, coins: 0, inventory: { shield: 0, ult: 1 } });
  });

  it('takes a held item once', () => {
    const s = memStorage({ [SHOP_KEY]: '{"shield":1,"ult":0}' });
    expect(takeItem('shield', s)).toBe(true);
    expect(loadInventory(s)).toEqual({ shield: 0, ult: 0 });
    expect(takeItem('shield', s)).toBe(false);
  });

  it('does not hand out the item when the coins cannot be saved', () => {
    const failing = { getItem: (k: string) => (k === COIN_BANK_KEY ? '200' : null), setItem: () => { throw new Error('quota'); } };
    expect(buyItem('shield', failing)).toMatchObject({ ok: false, reason: 'coins' });
  });
});
