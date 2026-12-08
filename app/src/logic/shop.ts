// Pure: must not import phaser.
import { loadCoinBank, spendCoins } from './coinBank';
import { defaultStorage, type StorageLike } from './localBest';

export type ShopItem = 'shield' | 'ult';

/** price in coins; each item can be held at most `max` at a time */
export const SHOP_ITEMS: Record<ShopItem, { price: number; max: number; title: string; desc: string }> = {
  shield: { price: 50, max: 1, title: '쉴드', desc: '게임 중 Q로 사용\n피격 1회 무효' },
  ult: { price: 150, max: 1, title: '궁극기', desc: '다음 판을\nULT ×1로 시작' },
};

export const SHOP_KEY = 'skyadventure.shop';

export interface ShopInventory {
  shield: number;
  ult: number;
}

const clampCount = (v: unknown, max: number): number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? Math.min(v, max) : 0;

export function loadInventory(storage: StorageLike | null = defaultStorage()): ShopInventory {
  try {
    const raw = storage?.getItem(SHOP_KEY);
    if (!raw) return { shield: 0, ult: 0 };
    const v = JSON.parse(raw) as Partial<Record<ShopItem, unknown>>;
    return { shield: clampCount(v?.shield, SHOP_ITEMS.shield.max), ult: clampCount(v?.ult, SHOP_ITEMS.ult.max) };
  } catch {
    return { shield: 0, ult: 0 };
  }
}

function saveInventory(inv: ShopInventory, storage: StorageLike | null): boolean {
  try {
    storage?.setItem(SHOP_KEY, JSON.stringify(inv));
    return true;
  } catch {
    return false;
  }
}

export type BuyResult =
  | { ok: true; coins: number; inventory: ShopInventory }
  | { ok: false; reason: 'owned' | 'coins'; coins: number; inventory: ShopInventory };

/** Buys one `item`: fails when already holding the max ('owned') or short of coins ('coins'). */
export function buyItem(item: ShopItem, storage: StorageLike | null = defaultStorage()): BuyResult {
  const inventory = loadInventory(storage);
  const coins = loadCoinBank(storage);
  if (inventory[item] >= SHOP_ITEMS[item].max) return { ok: false, reason: 'owned', coins, inventory };
  const paid = spendCoins(SHOP_ITEMS[item].price, storage);
  if (!paid.ok) return { ok: false, reason: 'coins', coins: paid.total, inventory };
  const next = { ...inventory, [item]: inventory[item] + 1 };
  saveInventory(next, storage);
  return { ok: true, coins: paid.total, inventory: next };
}

/** Uses up one held `item` (run start for ult, Q press for shield). Returns false when none is held. */
export function takeItem(item: ShopItem, storage: StorageLike | null = defaultStorage()): boolean {
  const inventory = loadInventory(storage);
  if (inventory[item] <= 0) return false;
  saveInventory({ ...inventory, [item]: inventory[item] - 1 }, storage);
  return true;
}
