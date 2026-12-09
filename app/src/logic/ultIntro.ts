// Pure: must not import phaser.
import { defaultStorage, type StorageLike } from './localBest';

/** set once the player has closed the Lv22 ult-evolution intro on this browser */
export const ULT_INTRO_KEY = 'skyadventure.ultIntroSeen';

export function loadUltIntroSeen(storage: StorageLike | null = defaultStorage()): boolean {
  try {
    return storage?.getItem(ULT_INTRO_KEY) === '1';
  } catch {
    return false; // blocked storage: show the intro again rather than never
  }
}

export function markUltIntroSeen(storage: StorageLike | null = defaultStorage()): void {
  try {
    storage?.setItem(ULT_INTRO_KEY, '1');
  } catch {
    // ignore blocked storage
  }
}

/** Text of the one-time Lv22 intro card (GameScene lays it out). */
export const ULT_INTRO_TEXT = {
  header: 'Lv22 달성!',
  title: '궁극기 증강',
  lead: '이제부터 무기 대신 궁극기와 기동력이 강해집니다',
  how: ['궁극기(Space): 화면의 적 전멸 · 보스 피해 · 1.5초 무적', '증강 후에는 적 탄까지 지우고 게이지가 더 빨리 찹니다'],
  levels: ['Lv22  사용권 +1 · 충전 ×1.5 · 이동 속도 +20%', 'Lv23  충전 ×2', 'Lv24  충전 ×2.5 · 금빛 파동(보스 피해 15%)'],
  confirm: '확인',
  hint: '클릭 또는 Enter 키로 계속',
} as const;
