// Pure rules: must not import phaser.
import type { Evolution } from './weapon';

export const EVOLUTION_CARDS: ReadonlyArray<{ id: Evolution; title: string; desc: string; color: number }> = [
  { id: 'pet', title: '펫 추가', desc: '반대편에 펫이 하나 더 생겨\n함께 사격 (3→4→5발)', color: 0x80deea },
  { id: 'beam', title: '무기 증강', desc: '광선 탄 2줄로 바뀌고\n레벨마다 굵어짐', color: 0x40c4ff },
  { id: 'ult', title: '궁극기 증강', desc: '궁극기 +1, 충전 가속,\n적 탄까지 제거', color: 0xb388ff },
];
