// Pure rules: must not import phaser.
import type { Evolution } from './weapon';

export interface EvolutionCard {
  id: Evolution;
  title: string;
  /** one-line summary under the title */
  summary: string;
  /** what Lv22 / 23 / 24 give, one line each */
  levels: readonly [string, string, string];
  color: number;
}

export const EVOLUTION_CARDS: ReadonlyArray<EvolutionCard> = [
  { id: 'pet', title: '펫 추가', summary: '펫이 하나 더 생겨 함께 사격', levels: ['Lv22  펫 2마리 · 3발', 'Lv23  4발', 'Lv24  5발'], color: 0x80deea },
  { id: 'beam', title: '무기 증강', summary: '관통 광선 2줄로 바뀜', levels: ['Lv22  광선 2줄', 'Lv23  더 굵고 강하게', 'Lv24  최대 굵기'], color: 0x40c4ff },
  { id: 'ult', title: '궁극기 증강', summary: '적 탄까지 지우는 궁극기', levels: ['Lv22  +1회 · 충전 ×1.5', 'Lv23  충전 ×2', 'Lv24  ×2.5 · 금빛 파동'], color: 0xb388ff },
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
