import { calculateScore, type GameResult } from '@shared/scoring';

/** Best run kept in this browser only (no server / login). */
export const LOCAL_BEST_KEY = 'skyadventure.localBest';

export interface LocalBest {
  score: number;
  kills: number;
  survivalMs: number;
  bossScore?: number;
}

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export function defaultStorage(): StorageLike | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadLocalBest(storage: StorageLike | null = defaultStorage()): LocalBest | null {
  try {
    const raw = storage?.getItem(LOCAL_BEST_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<LocalBest>;
    if (typeof v.score === 'number' && typeof v.kills === 'number' && typeof v.survivalMs === 'number') {
      return { score: v.score, kills: v.kills, survivalMs: v.survivalMs, ...(typeof v.bossScore === 'number' ? { bossScore: v.bossScore } : {}) };
    }
  } catch {
    // ignore broken / blocked storage
  }
  return null;
}

/** Records the run if it beats the stored best. Returns the best after this run. */
export function recordLocalBest(
  result: GameResult,
  storage: StorageLike | null = defaultStorage(),
): { best: LocalBest; isNewBest: boolean } {
  const current: LocalBest = { score: calculateScore(result.kills, result.survivalMs, result.bossScore ?? 0), ...result };
  const prev = loadLocalBest(storage);
  if (prev && prev.score >= current.score) return { best: prev, isNewBest: false };
  try {
    storage?.setItem(LOCAL_BEST_KEY, JSON.stringify(current));
  } catch {
    // ignore: best simply isn't persisted
  }
  return { best: current, isNewBest: true };
}
