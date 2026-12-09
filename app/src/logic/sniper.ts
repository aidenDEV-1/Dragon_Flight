// Pure: must not import phaser.
import { beforeSecondBoss } from './difficulty';

export type SniperMode = 'edge' | 'diagonal' | 'laser';
export type EdgeSide = 'top' | 'left' | 'right' | 'bottom';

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
  /** laser snipers stop this far inside the screen edge (body center) */
  edgeInset: 24,
  /** laser snipers allowed on screen at once until the 2nd boss appears */
  earlyMaxOnScreen: 3,
  /** from the 2nd boss on: never more than this many laser snipers at once */
  lateMaxOnScreen: 4,
  /** bottom snipers sit higher so they clear the DASH/ULT gauges */
  bottomInset: 40,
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

/**
 * Regular snipers are laser-only (bullet sniping moved to the fortress drones).
 * The random value is still consumed by the caller so stubbed random sequences keep their order;
 * edge/diagonal code paths are kept but unreachable — re-enable them here if needed.
 */
export function pickSniperMode(_random: number): SniperMode {
  return 'laser';
}

export function pickEdgeSide(random: number): EdgeSide {
  if (random < 1 / 3) return 'top';
  if (random < 2 / 3) return 'left';
  return 'right';
}

/** From the 2nd boss on: laser snipers enter from any edge (quarters: top, left, right, bottom). */
export function pickLaserSide(random: number): EdgeSide {
  if (random < 0.25) return 'top';
  if (random < 0.5) return 'left';
  if (random < 0.75) return 'right';
  return 'bottom';
}

/** Until the 2nd boss appears (no kill yet, or one kill and no boss on screen) laser snipers are capped. */
export function sniperCapApplies(bossesDefeated: number, bossAlive: boolean): boolean {
  return beforeSecondBoss(bossesDefeated, bossAlive);
}
