import type { BulletLook } from '../logic/weapon';

export type CrescentLook = Extract<BulletLook, 'crescent' | 'crescentAmber' | 'crescentOrange' | 'crescentEmber' | 'crescentBlaze' | 'crescentInferno'>;

export interface CrescentStyle {
  color: number;
  /** glow layers as [lineWidth, alpha], widest first; max lineWidth / 2 must fit in the pad */
  glow: ReadonlyArray<readonly [number, number]>;
  /** white highlight arc on the top edge */
  rim: { width: number; alpha: number };
}

/**
 * Lune: a radius-7 circle minus the same circle shifted 7px down. About 14 wide and 10.5 tall.
 * BootScene's arc angles assume radius === offset; recompute them if either changes.
 */
export const CRESCENT_GEOM = { radius: 7, offset: 7, pad: 5, bodyWidth: 14, bodyHeight: 11 } as const;

/** texture = crescent + glow pad on every side */
export const CRESCENT_TEXTURE = {
  width: CRESCENT_GEOM.radius * 2 + CRESCENT_GEOM.pad * 2, // 24
  height: CRESCENT_GEOM.bodyHeight + CRESCENT_GEOM.pad * 2, // 21
} as const;

export const CRESCENT_STYLES: Record<CrescentLook, CrescentStyle> = {
  crescent: { color: 0xffb74d, glow: [[6, 0.15]], rim: { width: 1.2, alpha: 0.75 } }, // Lv9
  crescentAmber: { color: 0xffa726, glow: [[6, 0.2]], rim: { width: 1.2, alpha: 0.75 } }, // Lv10-11
  crescentOrange: { color: 0xff9800, glow: [[6, 0.2], [3, 0.3]], rim: { width: 1.2, alpha: 0.75 } }, // Lv12-13
  crescentEmber: { color: 0xff6d00, glow: [[8, 0.15], [4, 0.3]], rim: { width: 1.2, alpha: 0.75 } }, // Lv14
  crescentBlaze: { color: 0xff3d00, glow: [[10, 0.14], [6, 0.25], [3, 0.4]], rim: { width: 1.2, alpha: 0.75 } }, // Lv15
  crescentInferno: { color: 0xe53935, glow: [[10, 0.2], [6, 0.32], [3, 0.5]], rim: { width: 1.8, alpha: 1 } }, // Lv16-21
};

export function isCrescentLook(look: BulletLook): look is CrescentLook {
  return look in CRESCENT_STYLES;
}
