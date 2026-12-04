// Pure rules: must not import phaser.
import type { Evolution } from './weapon';

export const EVOLUTION_CARDS: ReadonlyArray<{ id: Evolution; title: string; desc: string; color: number }> = [
  { id: 'pet', title: '펫 추가', desc: '반대편에 펫이 하나 더 생겨\n함께 사격 (3→4→5발)', color: 0x80deea },
  { id: 'beam', title: '무기 증강', desc: '광선 탄 2줄로 바뀌고\n레벨마다 굵어짐', color: 0x40c4ff },
  { id: 'ult', title: '궁극기 증강', desc: '궁극기 +1, 충전 가속,\n적 탄까지 제거', color: 0xb388ff },
];

const isUlt = (evo: Evolution | null, level: number, from: number) => evo === 'ult' && level >= from;

/** Ultimate gauge gain multiplier: x1.5 / x2 / x2.5 at Lv22 / 23 / 24 of the ult evolution. */
export function ultChargeMultiplier(evo: Evolution | null, level: number): number {
  if (isUlt(evo, level, 24)) return 2.5;
  if (isUlt(evo, level, 23)) return 2;
  if (isUlt(evo, level, 22)) return 1.5;
  return 1;
}

export function ultClearsBullets(evo: Evolution | null, level: number): boolean {
  return isUlt(evo, level, 22);
}

/** Lv24 ult evolution: golden 5-ring wave, golden flash, bigger boss damage. */
export function isUltFinal(evo: Evolution | null, level: number): boolean {
  return isUlt(evo, level, 24);
}

export const ULT_FINAL_BOSS_RATIO = 0.15;

/** Top-of-screen notice when the ult evolution grows (ult evolution only). */
export function evolutionBanner(evo: Evolution | null, level: number): string | null {
  if (evo !== 'ult') return null;
  if (level === 23) return '궁극기 충전 X2';
  if (level === 24) return '궁극기 최종 진화';
  return null;
}
