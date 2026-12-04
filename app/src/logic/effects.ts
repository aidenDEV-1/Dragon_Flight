// Pure rules: must not import phaser.
import { LINE_SPACING_PX } from './weapon';

export const MUZZLE_FLASH = {
  durationMs: 75,
  startAlpha: 0.9,
  startScaleY: 0.6,
  endScaleY: 1.1,
  /** width for one line: 14px crescent + 4px each side */
  baseWidthPx: 22,
  /** y offset from the ship's centre (up is negative) */
  offsetY: -20,
  textureWidth: 32,
  textureHeight: 16,
} as const;

/** Flash width that covers every line: (lines - 1) * LINE_SPACING_PX + baseWidthPx. */
export function muzzleFlashWidthPx(lines: number): number {
  const n = Number.isFinite(lines) ? Math.max(1, Math.trunc(lines)) : 1;
  return (n - 1) * LINE_SPACING_PX + MUZZLE_FLASH.baseWidthPx;
}

/** ms since the shot → this frame's alpha / scaleY; null (hidden) before the shot or once it has faded. */
export function muzzleFlashFrame(sinceMs: number): { alpha: number; scaleY: number } | null {
  if (!(sinceMs >= 0) || sinceMs >= MUZZLE_FLASH.durationMs) return null;
  const t = sinceMs / MUZZLE_FLASH.durationMs;
  return {
    alpha: MUZZLE_FLASH.startAlpha * (1 - t),
    scaleY: MUZZLE_FLASH.startScaleY + (MUZZLE_FLASH.endScaleY - MUZZLE_FLASH.startScaleY) * t,
  };
}

export const HIT_SPARK = {
  count: 3,
  speedMin: 60,
  speedMax: 140,
  /** Phaser angles in degrees: 270 is up. A 120° fan pointing up */
  angleMin: 210,
  angleMax: 330,
  lifespanMinMs: 120,
  lifespanMaxMs: 180,
  startAlpha: 0.9,
  /** alive cap per color emitter: keeps piercing barrages cheap */
  maxAlive: 90,
  depth: 12,
} as const;
