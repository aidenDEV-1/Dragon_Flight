import { defaultStorage, type StorageLike } from './localBest';

/** Total coins collected across runs, kept in this browser only. */
export const COIN_BANK_KEY = 'skyadventure.coins';

const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;

export function loadCoinBank(storage: StorageLike | null = defaultStorage()): number {
  try {
    const raw = storage?.getItem(COIN_BANK_KEY);
    if (!raw) return 0;
    const v: unknown = JSON.parse(raw);
    return isCount(v) ? v : 0;
  } catch {
    return 0; // broken / blocked storage
  }
}

/** Adds this run's coins and returns the new total (still returned when saving fails). */
export function depositCoins(amount: number, storage: StorageLike | null = defaultStorage()): number {
  const current = loadCoinBank(storage);
  if (!isCount(amount) || amount === 0) return current;
  const total = current + amount;
  try {
    storage?.setItem(COIN_BANK_KEY, JSON.stringify(total));
  } catch {
    // ignore: the total simply isn't persisted
  }
  return total;
}

/** Takes `amount` coins if the bank holds enough. Returns whether it did and the (new) total. */
export function spendCoins(amount: number, storage: StorageLike | null = defaultStorage()): { ok: boolean; total: number } {
  const current = loadCoinBank(storage);
  if (!isCount(amount) || amount > current) return { ok: false, total: current };
  const total = current - amount;
  try {
    storage?.setItem(COIN_BANK_KEY, JSON.stringify(total));
  } catch {
    return { ok: false, total: current }; // could not save: do not hand out the item
  }
  return { ok: true, total };
}
