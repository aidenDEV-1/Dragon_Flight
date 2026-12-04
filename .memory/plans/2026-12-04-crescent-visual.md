# Plan: 초승달 탄 외형 강화 · 발사 섬광 · 히트 스파크

## Goal
결정 문서 [2026-12-04-crescent-visual](../decisions/2026-12-04-crescent-visual.md)를 구현한다.
- **초승달 외형 (Lv9~21):** 너비 14px, 중앙 두께 7px의 뾰족한 주황 초승달로 바꾼다.
  - Lv14~16에서는 색이 불꽃처럼 진해진다: `#ff6d00` → `#ff3d00` → `#e53935`.
  - 빛 번짐(glow)은 텍스처에 미리 굽는다.
  - 판정은 본체 크기인 14×11로 유지한다.
- **발사 섬광:** Lv9 이상에서 쏠 때마다 기체 앞에 75ms짜리 섬광이 번쩍인다. 폭은 줄 수에 비례한다.
- **히트 스파크:** 내 탄이 피해를 줄 때마다 작은 불티 3개가 튄다. 저격형과 등장 중인 보스에서는 생기지 않는다.
- **측정 기준:**
  - `npm --prefix app test` 통과
  - `npm --prefix app run build` 통과
  - `npm --prefix app run e2e` 12개 스위트 모두 PASS
  - Lv21 FPS 최소 ≥ 55 (`weapon-powerups`)
  - 통합 스트레스 테스트(`combat`): 평균 ≥ 55, 최소 ≥ 50
- **불변:** 피해, 관통, 줄 수, 간격, 연사 속도는 그대로 둔다.

## Phases
| Phase | Status | Summary | Blueprint |
| :--- | :--- | :--- | :--- |
| P01 | `in_progress` | 초승달 텍스처·look 정리 → 발사 섬광 → 히트 스파크·통합 검증 (3 Tasks) | [P01](../phases/2026-12-04-crescent-visual/P01-crescent-visual/phase.md) |
