// Pure rules: must not import phaser (Vitest runs in node without a canvas).

export interface DifficultyParams {
  /** ms between enemy spawns */
  spawnIntervalMs: number;
  /** enemy HP (one player bullet = 1 damage) */
  enemyHp: number;
  /** enemy fall speed, px/s */
  enemySpeed: number;
  /** enemy bullet speed, px/s */
  enemyBulletSpeed: number;
  /** ms between shots, per enemy */
  enemyFireIntervalMs: number;
}

export const DIFFICULTY_LIMITS = {
  minSpawnIntervalMs: 250,
  maxEnemyHp: 10,
  maxEnemySpeed: 320,
  maxEnemyBulletSpeed: 420,
  minEnemyFireIntervalMs: 900,
} as const;

export function getDifficulty(elapsedMs: number): DifficultyParams {
  const t = Math.max(0, Number.isFinite(elapsedMs) ? elapsedMs : 0) / 1000;
  return {
    spawnIntervalMs: Math.max(DIFFICULTY_LIMITS.minSpawnIntervalMs, Math.round(1200 - 15 * t)),
    enemyHp: Math.min(DIFFICULTY_LIMITS.maxEnemyHp, 1 + Math.floor(t / 20)),
    enemySpeed: Math.min(DIFFICULTY_LIMITS.maxEnemySpeed, 120 + 2 * t),
    enemyBulletSpeed: Math.min(DIFFICULTY_LIMITS.maxEnemyBulletSpeed, 180 + 3 * t),
    enemyFireIntervalMs: Math.max(DIFFICULTY_LIMITS.minEnemyFireIntervalMs, Math.round(2500 - 20 * t)),
  };
}
