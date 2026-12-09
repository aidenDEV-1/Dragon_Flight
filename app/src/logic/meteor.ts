// Pure rules: must not import phaser.

/**
 * After the 2nd boss: now and then an orange warning line marks a column, then a big fireball falls straight down
 * it, a little slower than normal bullets. It cannot be shot down. Paused while a boss is on screen.
 */
export const METEOR = {
  afterBosses: 2,
  everyMinMs: 3500,
  everyMaxMs: 6000,
  telegraphMs: 800,
  speed: 200, // px/s: ~3.9s from top to bottom
  edgeMarginPx: 40,
  startY: -30,
  color: 0xff9100,
} as const;

export function meteorsActive(bossesDefeated: number, bossAlive: boolean): boolean {
  return bossesDefeated >= METEOR.afterBosses && !bossAlive;
}

/** Delay until the next meteor warning; r in [0, 1). */
export function nextMeteorDelayMs(r: number): number {
  return METEOR.everyMinMs + r * (METEOR.everyMaxMs - METEOR.everyMinMs);
}

/** Column x for the meteor; r in [0, 1). */
export function meteorX(r: number, width: number): number {
  return METEOR.edgeMarginPx + r * (width - 2 * METEOR.edgeMarginPx);
}
