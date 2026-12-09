// Pure rules: must not import phaser.
import { EVOLUTION_LEVEL } from './weapon';

/**
 * Lv22+: the ult evolution is applied on its own (no choice). Lv22 / 23 / 24 are its steps;
 * Lv25-32 keep the Lv24 step.
 */
export const ULT_FINAL_LEVEL = 24;
export const ULT_FINAL_BOSS_RATIO = 0.15;
/** Lv22+: move speed x1.2, raised once and kept (dash speed unchanged) */
export const MOVE_SPEED_BOOST = 1.2;
/** popup when Lv22 is reached */
export const EVOLUTION_FLASH = '궁극기 증강!';

/** Ultimate gauge gain multiplier: x1.5 / x2 / x2.5 from Lv22 / 23 / 24. */
export function ultChargeMultiplier(level: number): number {
  if (level >= ULT_FINAL_LEVEL) return 2.5;
  if (level >= EVOLUTION_LEVEL + 1) return 2;
  if (level >= EVOLUTION_LEVEL) return 1.5;
  return 1;
}

export function ultClearsBullets(level: number): boolean {
  return level >= EVOLUTION_LEVEL;
}

/** Lv24+: golden 5-ring wave, golden flash, bigger boss damage. */
export function isUltFinal(level: number): boolean {
  return level >= ULT_FINAL_LEVEL;
}

export function moveSpeedMultiplier(level: number): number {
  return level >= EVOLUTION_LEVEL ? MOVE_SPEED_BOOST : 1;
}

/** true when a pickup takes the weapon from below Lv22 to Lv22+ */
export function reachedEvolution(prevLevel: number, nextLevel: number): boolean {
  return prevLevel < EVOLUTION_LEVEL && nextLevel >= EVOLUTION_LEVEL;
}

/** Top-of-screen notice when the ult evolution grows. */
export function evolutionBanner(level: number): string | null {
  if (level === EVOLUTION_LEVEL + 1) return '궁극기 충전 X2';
  if (level === ULT_FINAL_LEVEL) return '궁극기 최종 진화';
  return null;
}
