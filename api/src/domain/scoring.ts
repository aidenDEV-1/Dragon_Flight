// NOTE: api/src/domain/** is shared with the browser client via the `@shared/*` alias.
// Keep this file pure TypeScript: no Node APIs, no @azure/* imports, no imports outside domain/.

export const KILL_POINTS = 1;
export const SURVIVAL_POINTS_PER_SECOND = 10;
export const MAX_KILLS = 1_000_000;
export const MAX_SURVIVAL_MS = 86_400_000; // 24h
export const MAX_BOSS_SCORE = 10_000_000;

export interface GameResult {
  /** integer, 0..MAX_KILLS */
  kills: number;
  /** integer, 0..MAX_SURVIVAL_MS */
  survivalMs: number;
  /** integer, 0..MAX_BOSS_SCORE; optional for older clients */
  bossScore?: number;
}

/** score = kills × 1 + floor(survivalMs / 1000) × 10 + bossScore */
export function calculateScore(kills: number, survivalMs: number, bossScore = 0): number {
  return kills * KILL_POINTS + Math.floor(survivalMs / 1000) * SURVIVAL_POINTS_PER_SECOND + bossScore;
}

function isIntInRange(value: unknown, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max;
}

export function isValidGameResult(value: unknown): value is GameResult {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  return isIntInRange(candidate.kills, MAX_KILLS) && isIntInRange(candidate.survivalMs, MAX_SURVIVAL_MS)
    && (candidate.bossScore === undefined || isIntInRange(candidate.bossScore, MAX_BOSS_SCORE));
}
