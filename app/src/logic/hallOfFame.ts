// Hall of fame kept in this browser (no server). Pure: must not import phaser.
import { defaultStorage, type StorageLike } from './localBest';

export const HOF_KEY = 'skyadventure.hof';
export const HOF_RANK_SIZE = 7;

/** counted during one run (RunState.counters) */
export interface RunCounters {
  hits: number;
  heals: number;
  items: number;
  ults: number;
  dashes: number;
}
export type CounterKey = keyof RunCounters;

export interface HofRank {
  score: number;
  kills: number;
  survivalMs: number;
  /** Date.now() when the run ended */
  atMs: number;
  cleared: boolean;
}

export interface HallOfFame {
  /** best runs first, at most HOF_RANK_SIZE */
  ranks: HofRank[];
  /** best single-run value per counter */
  best: RunCounters;
  /** shop purchases so far (all runs) */
  shopBuys: number;
}

export function createCounters(): RunCounters {
  return { hits: 0, heals: 0, items: 0, ults: 0, dashes: 0 };
}

export function emptyHallOfFame(): HallOfFame {
  return { ranks: [], best: createCounters(), shopBuys: 0 };
}

const count = (v: unknown): number => (typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : 0);

function parseRank(v: unknown): HofRank | null {
  const r = v as Partial<HofRank> | null;
  if (!r || typeof r.score !== 'number' || typeof r.kills !== 'number' || typeof r.survivalMs !== 'number' || typeof r.atMs !== 'number') return null;
  return { score: r.score, kills: r.kills, survivalMs: r.survivalMs, atMs: r.atMs, cleared: r.cleared === true };
}

export function loadHallOfFame(storage: StorageLike | null = defaultStorage()): HallOfFame {
  try {
    const raw = storage?.getItem(HOF_KEY);
    if (!raw) return emptyHallOfFame();
    const v = JSON.parse(raw) as Partial<{ ranks: unknown[]; best: Partial<Record<CounterKey, unknown>>; shopBuys: unknown }>;
    const ranks = (Array.isArray(v.ranks) ? v.ranks : []).map(parseRank).filter((r): r is HofRank => r !== null);
    const b = v.best ?? {};
    return {
      ranks: sortRanks(ranks).slice(0, HOF_RANK_SIZE),
      best: { hits: count(b.hits), heals: count(b.heals), items: count(b.items), ults: count(b.ults), dashes: count(b.dashes) },
      shopBuys: count(v.shopBuys),
    };
  } catch {
    return emptyHallOfFame();
  }
}

function save(hof: HallOfFame, storage: StorageLike | null): void {
  try {
    storage?.setItem(HOF_KEY, JSON.stringify(hof));
  } catch {
    // ignore: the hall of fame simply isn't persisted
  }
}

/** higher score first; ties: the earlier run stays above */
export function sortRanks(ranks: HofRank[]): HofRank[] {
  return [...ranks].sort((a, b) => b.score - a.score || a.atMs - b.atMs);
}

/** Adds one finished run: ranks keep the top 7, best keeps each counter's max. Returns the new hall and the run's place (1..7, null = not ranked). */
export function addRun(hof: HallOfFame, rank: HofRank, counters: RunCounters): { hof: HallOfFame; place: number | null } {
  const ranks = sortRanks([...hof.ranks, rank]).slice(0, HOF_RANK_SIZE);
  const i = ranks.indexOf(rank);
  const best = { ...hof.best };
  for (const k of Object.keys(best) as CounterKey[]) best[k] = Math.max(best[k], count(counters[k]));
  return { hof: { ...hof, ranks, best }, place: i >= 0 ? i + 1 : null };
}

export function recordRun(rank: HofRank, counters: RunCounters, storage: StorageLike | null = defaultStorage()): { hof: HallOfFame; place: number | null } {
  const r = addRun(loadHallOfFame(storage), rank, counters);
  save(r.hof, storage);
  return r;
}

export function recordShopBuy(storage: StorageLike | null = defaultStorage()): HallOfFame {
  const hof = loadHallOfFame(storage);
  const next = { ...hof, shopBuys: hof.shopBuys + 1 };
  save(next, storage);
  return next;
}
