import type { BulletLook } from '../logic/weapon';

export type CrescentLook = Extract<BulletLook, 'crescent' | 'crescentAmber' | 'crescentOrange' | 'crescentEmber' | 'crescentBlaze' | 'crescentInferno'>;

/** Spark / muzzle-flash color per crescent look (the shots themselves are violet breath sprites). */
export interface CrescentStyle {
  color: number;
}

export const CRESCENT_STYLES: Record<CrescentLook, CrescentStyle> = {
  crescent: { color: 0xe9d5ff }, // Lv9
  crescentAmber: { color: 0xd8b4fe }, // Lv10-11
  crescentOrange: { color: 0xc084fc }, // Lv12-13
  crescentEmber: { color: 0xa855f7 }, // Lv14
  crescentBlaze: { color: 0x9333ea }, // Lv15
  crescentInferno: { color: 0xd946ef }, // Lv16-21
};

export function isCrescentLook(look: BulletLook): look is CrescentLook {
  return look in CRESCENT_STYLES;
}
