# Plan: 무기 개편 · 펫 · 저격형 무적 · 대쉬 · 코인 · 보너스 아이템

## Goal
결정 문서 [2026-11-29-weapon-dash-coins](../decisions/2026-11-29-weapon-dash-coins.md)를 구현한다.
- 모든 플레이어 탄이 위로 직진하고, 무기가 21단계 성장표(일반 탄 → 굵은 탄 → 관통 초승달 탄 → 색 변화 → 펫 유도탄)를 따른다.
- 저격형 본체는 어떤 공격으로도 제거되지 않는다.
- Shift 대쉬(120px/0.1s, 쿨 3s, 무적 0.1s, 가장자리 박치기 연출)가 동작한다.
- 코인이 드롭·자석 흡수되고 HUD·게임오버·누적 저장에 반영된다.
- 처치와 무관한 보너스 아이템이 15–20초(보스전 8–12초)마다 떨어진다.
- 측정 기준: `npm --prefix app test`, `npm --prefix app run build` 통과, `npm --prefix app run e2e` 전 스위트 PASS, Lv21+펫 상태 평균 FPS ≥ 55.

## Phases
| Phase | Status | Summary | Blueprint |
| :--- | :--- | :--- | :--- |
| P01 | `in_progress` | 무기·펫·저격형·대쉬·코인·보너스 드롭 구현 및 통합 검증 (7 Tasks) | [P01](../phases/2026-11-29-weapon-dash-coins/P01-weapon-dash-coins/phase.md) |
