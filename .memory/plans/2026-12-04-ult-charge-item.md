# Plan: 궁극기 사용권 아이템

## Goal
결정 문서 [2026-12-04-ult-charge-item](../decisions/2026-12-04-ult-charge-item.md)를 구현한다.
- **아이템:** 보라색 ULT 아이콘 아이템(28px, 약 30개 중 1개)을 먹으면 궁극기 사용권이 1개씩 쌓인다.
- **R 사용 순서:** 게이지가 100%면 게이지를 먼저 쓰고, 아니면 사용권 1개를 써서 게이지와 상관없이 궁극기를 쓴다.
- **HUD:** 보유 수를 `ULT ×N`으로 표시한다.
- **측정 기준:**
  - `npm --prefix app test` 통과
  - `npm --prefix app run build` 통과
  - `npm --prefix app run e2e` 12개 스위트 모두 PASS

## Phases
| Phase | Status | Summary | Blueprint |
| :--- | :--- | :--- | :--- |
| P01 | `done` ✅ | 사용권 상태·R 처리·HUD → 아이템(아이콘·드롭·픽업)·통합 검증 (2 Tasks) | [P01](../phases/2026-12-04-ult-charge-item/P01-ult-charge-item/phase.md) |
