# Plan: 게임 판 너비 576 → 720

## Goal
[결정](../decisions/2026-12-08-wider-field.md)대로 게임 좌표를 720×768로 넓힌다.
- 가로 이동·대시를 ×1.25로 늘리고, 적 스폰은 너비 비율로 자동 조정해 체감 난이도를 유지한다.
- 화면이 넓어져도 궁극기 파동·별 배경이 화면을 덮게 한다.

## Phases
| Phase | Status | Summary | Blueprint |
| :--- | :--- | :--- | :--- |
| P01 | `done ✅` | 너비 720 + 비율 맞춤 + 테스트·e2e·README (1 Task) | [P01](../phases/2026-12-08-wider-field/P01-wider-field/phase.md) |
