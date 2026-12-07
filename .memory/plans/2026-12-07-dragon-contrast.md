# Plan: 드래곤 기체 대비 올리기

## Goal
보라 드래곤 기체가 어두운 배경(`#0b1020`)에서 흐리게 보이는 문제를 고친다. 스프라이트 준비 스크립트에서 날갯짓 4프레임의 밝기·대비·채도를 **조금** 올린다.
- **측정 기준:** 프레임 평균 RGB가 약 (92, 65, 87) → (130 이상, 85 이상, 120 이상)으로 오른다.
- 크기(45×56)·판정(사다리꼴 14×26)·애니메이션은 그대로다.
- `npm --prefix app test`, `npm --prefix app run build`, e2e `effects dash` PASS.

## Phases
| Phase | Status | Summary | Blueprint |
| :--- | :--- | :--- | :--- |
| P01 | `done` | 스프라이트 스크립트에 밝기·대비·채도 보정 추가, 4프레임 재생성, 육안 확인 (1 Task) | [P01](../phases/2026-12-07-dragon-contrast/P01-dragon-contrast/phase.md) |
