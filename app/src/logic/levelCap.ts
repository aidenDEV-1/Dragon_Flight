// Pure rules: must not import phaser.

/** Highest weapon level reachable through P items in each boss stage. */
export const LEVEL_CAPS = { beforeBoss1: 8, boss1Fight: 13, beforeBoss2: 19, boss2Onward: 24 } as const;

/** Stage cap from boss progress: the next cap opens as soon as a boss appears. */
export function powerLevelCap(bossesDefeated: number, bossAlive: boolean): number {
  if (bossesDefeated <= 0) return bossAlive ? LEVEL_CAPS.boss1Fight : LEVEL_CAPS.beforeBoss1;
  if (bossesDefeated === 1) return bossAlive ? LEVEL_CAPS.boss2Onward : LEVEL_CAPS.beforeBoss2;
  return LEVEL_CAPS.boss2Onward;
}

/**
 * May a P item drop now? Falling P items already count toward the cap, so the cap can never be overshot;
 * missed ones stop counting once they leave the screen. At max level P is always allowed (rapid fire).
 */
export function allowPowerDrop(level: number, fallingPower: number, cap: number, maxLevel: number): boolean {
  if (level >= maxLevel) return true;
  return level + fallingPower < Math.min(cap, maxLevel);
}
