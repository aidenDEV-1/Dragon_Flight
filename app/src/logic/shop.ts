// Pure: must not import phaser.
import { spendCoins } from './coinBank';
import { defaultStorage, type StorageLike } from './localBest';

export type ShopItem = 'shield' | 'ult';

/** price in coins; items stack (no limit, 2026-12-16) */
export const SHOP_ITEMS: Record<ShopItem, { price: number; title: string; desc: string }> = {
  shield: { price: 50, title: '쉴드', desc: '게임 중 Q로 사용\n피격 1회 무효' },
  ult: { price: 150, title: '궁극기', desc: '입장할 때 선택\nULT ×1로 시작' },
};

export const SHOP_KEY = 'skyadventure.shop';
/** guard against broken saved values only; buying and the gacha keep adding up to this */
export const SHOP_STACK_CAP = 9999;

export interface ShopInventory {
  shield: number;
  ult: number;
}

const clampCount = (v: unknown): number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? Math.min(v, SHOP_STACK_CAP) : 0;

export function loadInventory(storage: StorageLike | null = defaultStorage()): ShopInventory {
  try {
    const raw = storage?.getItem(SHOP_KEY);
    if (!raw) return { shield: 0, ult: 0 };
    const v = JSON.parse(raw) as Partial<Record<ShopItem, unknown>>;
    return { shield: clampCount(v?.shield), ult: clampCount(v?.ult) };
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
  | { ok: false; reason: 'coins'; coins: number; inventory: ShopInventory };

/** Buys one more `item` (items stack): fails only when short of coins ('coins'). */
export function buyItem(item: ShopItem, storage: StorageLike | null = defaultStorage()): BuyResult {
  const inventory = loadInventory(storage);
  const paid = spendCoins(SHOP_ITEMS[item].price, storage);
  if (!paid.ok) return { ok: false, reason: 'coins', coins: paid.total, inventory };
  const next = { ...inventory, [item]: Math.min(inventory[item] + 1, SHOP_STACK_CAP) };
  saveInventory(next, storage);
  return { ok: true, coins: paid.total, inventory: next };
}

/** Adds one `item` (gacha prize). Returns the new inventory. */
export function addItem(item: ShopItem, storage: StorageLike | null = defaultStorage()): ShopInventory {
  const inventory = loadInventory(storage);
  const next = { ...inventory, [item]: Math.min(inventory[item] + 1, SHOP_STACK_CAP) };
  saveInventory(next, storage);
  return next;
}

/** Uses up one held `item` (run start for ult, Q press for shield). Returns false when none is held. */
export function takeItem(item: ShopItem, storage: StorageLike | null = defaultStorage()): boolean {
  const inventory = loadInventory(storage);
  if (inventory[item] <= 0) return false;
  saveInventory({ ...inventory, [item]: inventory[item] - 1 }, storage);
  return true;
}
