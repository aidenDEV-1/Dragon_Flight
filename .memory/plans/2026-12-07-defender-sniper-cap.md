# Plan: 방어형 내구도 축소 · 초반 레이저 저격형 최대 3마리

## Goal
[결정 문서](../decisions/2026-12-07-defender-sniper-cap.md)대로 바꾼다.
- **방어형:** 방어막 6 → 3번, 본체 2 → 1번(압박 4.0 이상에서 나오면 본체 2번 + 방어막이 깨지는 순간 5갈래)
- **레이저 저격형:** 2차 보스 등장 전까지 화면에 최대 3마리
- **측정 기준:** `npm --prefix app test`, `npm --prefix app run build`, e2e `enemies sniper` PASS

## Phases
| Phase | Status | Summary | Blueprint |
| :--- | :--- | :--- | :--- |
| P01 | `done` | T01 방어형 3+1, T02 저격형 동시 3마리 제한 | [P01](../phases/2026-12-07-defender-sniper-cap/P01-defender-sniper-cap/phase.md) |
