// Pure rules: must not import phaser.

/** The run ends with this boss: its kill starts the gold festival, then CLEAR. */
export const FINAL_BOSS_COUNT = 3;

export const GOLD_FESTIVAL = {
  durationMs: 5000, // coins rain this long
  intervalMs: 50, // one coin every 50ms → 100 coins
  fallSpeed: 520, // px/s, no magnet
  edgeMarginPx: 24,
  tailMs: 1500, // the last coins fall off the screen before CLEAR
} as const;

export function isFinalBossKill(bossesDefeated: number): boolean {
  return bossesDefeated >= FINAL_BOSS_COUNT;
}

/** Festival coins that should have fallen by `sinceStartMs` (the first one at 0). */
export function festivalCoinsDue(sinceStartMs: number): number {
  if (sinceStartMs < 0) return 0;
  const total = Math.round(GOLD_FESTIVAL.durationMs / GOLD_FESTIVAL.intervalMs);
  return Math.min(total, Math.floor(sinceStartMs / GOLD_FESTIVAL.intervalMs) + 1);
}

export function festivalOver(sinceStartMs: number): boolean {
  return sinceStartMs >= GOLD_FESTIVAL.durationMs + GOLD_FESTIVAL.tailMs;
}
