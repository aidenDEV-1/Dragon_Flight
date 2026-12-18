// Pure: must not import phaser.
import { spendCoins } from './coinBank';
import { defaultStorage, type StorageLike } from './localBest';
import { addItem } from './shop';
import { addSkinPull, loadSkins, maxStage, SKIN_IDS, skinCopies, type DragonStage, type SkinId } from './skins';

/** 500-coin summon (2026-12-18-dragon-shop D03): weights in percent, in draw order. A dragon is one of the six (violet too), evenly. */
export const GACHA = {
  price: 500,
  weights: { miss: 30, shield: 35, ult: 20, dragon: 15 },
} as const;

export type GachaPrize = { kind: 'miss' } | { kind: 'shield' } | { kind: 'ult' } | { kind: 'dragon'; skin: SkinId };

/** what a dragon prize did to the collection */
export interface DragonGain {
  copies: number;
  /** highest open stage after this pull */
  stage: DragonStage;
  /** the pull opened a new stage (II or III) */
  evolved: boolean;
  /** the first copy of a locked dragon */
  isNew: boolean;
}

const unit = (rand: () => number) => Math.min(Math.max(rand(), 0), 0.999999);

/** rand() in [0, 1): called once, and once more for which dragon. */
export function drawGacha(rand: () => number): GachaPrize {
  const w = GACHA.weights;
  const total = w.miss + w.shield + w.ult + w.dragon;
  let r = unit(rand) * total;
  if ((r -= w.miss) < 0) return { kind: 'miss' };
  if ((r -= w.shield) < 0) return { kind: 'shield' };
  if ((r -= w.ult) < 0) return { kind: 'ult' };
  const i = Math.min(SKIN_IDS.length - 1, Math.floor(unit(rand) * SKIN_IDS.length));
  return { kind: 'dragon', skin: SKIN_IDS[i] };
}

export type GachaResult =
  | { ok: true; prize: GachaPrize; coins: number; dragon: DragonGain | null }
  | { ok: false; reason: 'coins'; coins: number };

/** Pays GACHA.price and hands out the prize at once (shield / ult into the inventory, a dragon copy into the skins). */
export function pullGacha(rand: () => number = Math.random, storage: StorageLike | null = defaultStorage()): GachaResult {
  const paid = spendCoins(GACHA.price, storage);
  if (!paid.ok) return { ok: false, reason: 'coins', coins: paid.total };
  const prize = drawGacha(rand);
  let dragon: DragonGain | null = null;
  if (prize.kind === 'shield' || prize.kind === 'ult') addItem(prize.kind, storage);
  else if (prize.kind === 'dragon') {
    const before = loadSkins(storage);
    const after = addSkinPull(prize.skin, storage);
    const was = maxStage(before, prize.skin);
    const now = maxStage(after, prize.skin) as DragonStage; // >= 1 after a pull
    dragon = { copies: skinCopies(after, prize.skin), stage: now, evolved: was > 0 && now > was, isNew: was === 0 };
  }
  return { ok: true, prize, coins: paid.total, dragon };
}
