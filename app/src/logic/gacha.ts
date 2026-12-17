// Pure: must not import phaser.
import { spendCoins } from './coinBank';
import { defaultStorage, type StorageLike } from './localBest';
import { addItem } from './shop';
import { addSkinPull, NEW_SKINS, type NewSkinId } from './skins';

/** 500-coin draw (2026-12-16-dragon-skins D02): weights in percent, in draw order. A dragon is one of the five, evenly. */
export const GACHA = {
  price: 500,
  weights: { miss: 57, shield: 25, ult: 15, dragon: 3 },
} as const;

export type GachaPrize = { kind: 'miss' } | { kind: 'shield' } | { kind: 'ult' } | { kind: 'dragon'; skin: NewSkinId };

/** rand() in [0, 1): called once, and once more for which dragon. */
export function drawGacha(rand: () => number): GachaPrize {
  const w = GACHA.weights;
  const total = w.miss + w.shield + w.ult + w.dragon;
  let r = Math.min(Math.max(rand(), 0), 0.999999) * total;
  if ((r -= w.miss) < 0) return { kind: 'miss' };
  if ((r -= w.shield) < 0) return { kind: 'shield' };
  if ((r -= w.ult) < 0) return { kind: 'ult' };
  const i = Math.min(NEW_SKINS.length - 1, Math.floor(Math.min(Math.max(rand(), 0), 0.999999) * NEW_SKINS.length));
  return { kind: 'dragon', skin: NEW_SKINS[i] };
}

export type GachaResult = { ok: true; prize: GachaPrize; coins: number } | { ok: false; reason: 'coins'; coins: number };

/** Pays GACHA.price and hands out the prize (shield / ult into the inventory, a dragon pull into the skins). */
export function pullGacha(rand: () => number = Math.random, storage: StorageLike | null = defaultStorage()): GachaResult {
  const paid = spendCoins(GACHA.price, storage);
  if (!paid.ok) return { ok: false, reason: 'coins', coins: paid.total };
  const prize = drawGacha(rand);
  if (prize.kind === 'shield' || prize.kind === 'ult') addItem(prize.kind, storage);
  else if (prize.kind === 'dragon') addSkinPull(prize.skin, storage);
  return { ok: true, prize, coins: paid.total };
}
