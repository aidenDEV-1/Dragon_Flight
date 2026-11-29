// Pure: must not import phaser.

export type SniperMode = 'edge' | 'diagonal' | 'laser';
export type EdgeSide = 'top' | 'left' | 'right';

export const SNIPER = {
  enterMs: 600,
  shots: 3,
  cycleMs: 2000,
  alignMs: 300,
  telegraphMs: 500,
  laserMs: 300,
  laserHalfWidth: 6,
  bulletSpeed: 900,
  exitSpeed: 200,
} as const;

export type SniperPhase = 'enter' | 'align' | 'telegraph' | 'cooldown' | 'leave';

export function sniperTimeline(ageMs: number): { phase: SniperPhase; shotIndex: number } {
  if (ageMs < SNIPER.enterMs) return { phase: 'enter', shotIndex: 0 };
  const rel = ageMs - SNIPER.enterMs;
  const i = Math.floor(rel / SNIPER.cycleMs);
  if (i >= SNIPER.shots) return { phase: 'leave', shotIndex: SNIPER.shots };
  const t = rel - i * SNIPER.cycleMs;
  if (t < SNIPER.alignMs) return { phase: 'align', shotIndex: i };
  if (t < SNIPER.alignMs + SNIPER.telegraphMs) return { phase: 'telegraph', shotIndex: i };
  return { phase: 'cooldown', shotIndex: i };
}

/** Age at which shot `i` fires (end of its telegraph). */
export function fireAgeMs(shotIndex: number): number {
  return SNIPER.enterMs + shotIndex * SNIPER.cycleMs + SNIPER.alignMs + SNIPER.telegraphMs;
}

export function pickSniperMode(random: number): SniperMode {
  if (random < 1 / 3) return 'edge';
  if (random < 2 / 3) return 'diagonal';
  return 'laser';
}

export function pickEdgeSide(random: number): EdgeSide {
  if (random < 1 / 3) return 'top';
  if (random < 2 / 3) return 'left';
  return 'right';
}
