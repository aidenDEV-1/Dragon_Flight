import type { BulletLook } from '../logic/weapon';

export type CrescentLook = Extract<BulletLook, 'crescent' | 'crescentAmber' | 'crescentOrange' | 'crescentEmber' | 'crescentBlaze' | 'crescentInferno' | 'dragon17' | 'dragon18' | 'dragon19' | 'dragon20' | 'dragon21'>;

/** Spark / muzzle-flash color per crescent look (the shots themselves are violet breath sprites). */
export interface CrescentStyle {
  color: number;
}

export const CRESCENT_STYLES: Record<CrescentLook, CrescentStyle> = {
  crescent: { color: 0xe9d5ff }, // Lv9-10
  crescentAmber: { color: 0xd8b4fe }, // Lv11-12
  crescentOrange: { color: 0xc084fc }, // Lv13
  crescentEmber: { color: 0xa855f7 }, // Lv14
  crescentBlaze: { color: 0x9333ea }, // Lv15
  crescentInferno: { color: 0xd946ef }, // Lv16
  dragon17: { color: 0xe879f9 }, // Lv17
  dragon18: { color: 0xf0abfc }, // Lv18
  dragon19: { color: 0xc4b5fd }, // Lv19
  dragon20: { color: 0xa78bfa }, // Lv20
  dragon21: { color: 0xf5d0fe }, // Lv21 (and Lv22-24 pet / ult evolutions)
};

export function isCrescentLook(look: BulletLook): look is CrescentLook {
  return look in CRESCENT_STYLES;
}
