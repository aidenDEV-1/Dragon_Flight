import type { DragonStage, SkinId } from '../logic/skins';

/** shop names (2026-12-18-dragon-shop D02); color = the name tint on the reveal window */
export const DRAGON_INFO: Record<SkinId, { name: string; desc: string; color: string }> = {
  violet: { name: '자수정의 용', desc: '모든 모험의 시작을 함께하는 용', color: '#d6b0ff' },
  jade: { name: '비취의 용', desc: '푸른 숲의 생명력을 품은 용', color: '#8fe08a' },
  ice: { name: '빙결의 용', desc: '차가운 서리의 마력을 지닌 용', color: '#8fdcff' },
  ember: { name: '화염의 용', desc: '타오르는 불꽃을 다루는 용', color: '#ff9a6a' },
  pearl: { name: '진주의 용', desc: '새벽빛 진주의 기운을 두른 용', color: '#fff1d0' },
  obsidian: { name: '흑요석의 용', desc: '어둠 속 청록빛 마력을 품은 용', color: '#6fe8d6' },
};

export const STAGE_LABEL: Record<DragonStage, string> = { 1: 'Ⅰ', 2: 'Ⅱ', 3: 'Ⅲ' };
