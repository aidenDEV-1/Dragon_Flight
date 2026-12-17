import { COLORS } from './constants';
import { CRESCENT_STYLES, type CrescentLook } from './crescent';
import type { SkinId } from '../logic/skins';

/** Effect colors that follow the equipped dragon: hit sparks / muzzle flash per level, early shots, the Lv4-8 leaf, the dash afterimage. */
export interface SkinPalette {
  playerBullet: number;
  leaf: number;
  pet: number;
  crescent: Record<CrescentLook, number>;
}

const violetCrescent = Object.fromEntries(Object.entries(CRESCENT_STYLES).map(([k, s]) => [k, s.color])) as Record<CrescentLook, number>;

export const SKIN_PALETTES: Record<SkinId, SkinPalette> = {
  violet: { playerBullet: COLORS.playerBullet, leaf: COLORS.leaf, pet: COLORS.pet, crescent: violetCrescent },
  jade: {
    playerBullet: 0x80fff8, leaf: 0x86ef8f, pet: 0x80ea91,
    crescent: { crescent: 0xd5ffe5, crescentAmber: 0xb4fed0, crescentOrange: 0x84fcb1, crescentEmber: 0x55f797, crescentBlaze: 0x33ea77, crescentInferno: 0x46ef81, dragon17: 0x79f984, dragon18: 0xabfcb3, dragon19: 0xb5fdbc, dragon20: 0x8bfa9b, dragon21: 0xd0feda },
  },
  ice: {
    playerBullet: 0x8095ff, leaf: 0x86dcef, pet: 0x80b5ea,
    crescent: { crescent: 0xd5f8ff, crescentAmber: 0xb4f2fe, crescentOrange: 0x84e9fc, crescentEmber: 0x55dcf7, crescentBlaze: 0x33cdea, crescentInferno: 0x46d5ef, dragon17: 0x79e2f9, dragon18: 0xabedfc, dragon19: 0xb5f0fd, dragon20: 0x8be4fa, dragon21: 0xd0f4fe },
  },
  ember: {
    playerBullet: 0xffe880, leaf: 0xef9486, pet: 0xea8080,
    crescent: { crescent: 0xffd5d7, crescentAmber: 0xfeb4b8, crescentOrange: 0xfc8490, crescentEmber: 0xf7555d, crescentBlaze: 0xea333f, crescentInferno: 0xef4650, dragon17: 0xf98b79, dragon18: 0xfcb6ab, dragon19: 0xfdc0b5, dragon20: 0xfa9f8b, dragon21: 0xfedad0 },
  },
  pearl: {
    playerBullet: 0xffdf80, leaf: 0xefce86, pet: 0xeab780,
    crescent: { crescent: 0xfff3d5, crescentAmber: 0xfee9b4, crescentOrange: 0xfcd984, crescentEmber: 0xf7c755, crescentBlaze: 0xeab333, crescentInferno: 0xefbc46, dragon17: 0xf9d179, dragon18: 0xfce3ab, dragon19: 0xfde7b5, dragon20: 0xfad88b, dragon21: 0xfef0d0 },
  },
  obsidian: {
    playerBullet: 0x80d9ff, leaf: 0x86efcc, pet: 0x80eae0,
    crescent: { crescent: 0xd5fff6, crescentAmber: 0xb4feef, crescentOrange: 0x84fce2, crescentEmber: 0x55f7d5, crescentBlaze: 0x33eabe, crescentInferno: 0x46efc5, dragon17: 0x79f9ce, dragon18: 0xabfcdf, dragon19: 0xb5fde5, dragon20: 0x8bfad7, dragon21: 0xd0fef2 },
  },
};
