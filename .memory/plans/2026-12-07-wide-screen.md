# Plan: 화면 넓히기 (720×960, 개체 1.25배)

## Goal
[결정 문서](../decisions/2026-12-07-wide-screen.md)대로 게임 좌표계를 480×800 → **576×768**로 바꾼다. 화면에서는 720×960 판에 모든 개체가 1.25배로 보이는 것과 같다.
- 판 경계에 묶인 하드코딩 값(지뢰·요새 레이저·포격함 순찰 범위, 보스 체력 바 폭, 진화 카드 위치, 저격형 등장 범위)을 새 폭·높이에 맞춘다.
- **측정 기준:**
  - `npm --prefix app test`, `npm --prefix api test`, `npm --prefix app run build` PASS
  - e2e 12개 스위트 PASS, FPS ≥ 55 유지
  - 스크린샷에서 판이 3:4 비율이고 HUD·보스 바·진화 카드가 화면 안에 가운데 정렬로 보임

## Phases
| Phase | Status | Summary | Blueprint |
| :--- | :--- | :--- | :--- |
| P01 | `done` | 좌표계 576×768 전환, 경계 하드코딩 정리, 단위·e2e 기대값 갱신, 전체 검증 (1 Task) | [P01](../phases/2026-12-07-wide-screen/P01-wide-screen/phase.md) |
