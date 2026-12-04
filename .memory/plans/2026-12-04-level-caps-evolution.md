# Plan: P 레벨 상한 · Lv22~24 진화 선택

## Goal
결정 문서 [2026-12-04-level-caps-evolution](../decisions/2026-12-04-level-caps-evolution.md)를 구현한다.
- **P 레벨 상한:** 보스 진행 구간별로 Lv8 / 13 / 19 / 24이고, 넘치는 P는 코인 1개가 된다.
- **만렙 Lv24:** Lv22에 진화 카드 3장 중 하나를 마우스로 고른다(펫 추가 / 광선 무기 / 궁극기 증강).
- **펫 사격:** 모든 펫이 유도탄 대신 적 방향 직선 사격을 한다.
- **측정 기준:**
  - `npm --prefix app test` 통과
  - `npm --prefix app run build` 통과
  - `npm --prefix app run e2e` 12개 스위트 PASS(무작위 흔들림 4건은 재실행으로 확인)
  - FPS 기준 유지

## Phases
| Phase | Status | Summary | Blueprint |
| :--- | :--- | :--- | :--- |
| P01 | `done` ✅ | 레벨 상한 → Lv22~24·진화 카드·광선 무기 → 펫 직선 사격·두 번째 펫 → 궁극기 진화·통합 검증 (4 Tasks) | [P01](../phases/2026-12-04-level-caps-evolution/P01-level-caps-evolution/phase.md) |
