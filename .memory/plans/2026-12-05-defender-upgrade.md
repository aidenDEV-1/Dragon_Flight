# Plan: 방어형 적 강화 · 색 정리

## Goal
결정 문서 [2026-12-05-defender-upgrade](../decisions/2026-12-05-defender-upgrade.md)를 구현한다.
- **내구도:** 방어막이 일제 사격 6번을 완전히 막고, 그 뒤 본체는 2번 맞으면 죽는다(무기·주기 무관).
- **방어막 표시:** 링이 맞을수록 흐려진다.
- **공격:** 1.8초 장전 모션 뒤 빨간 14px 탄 3갈래를 쏘고, 방어막이 깨지면 격분해 1.1초마다 5갈래를 쏜다.
- **외형:** 강철 회색 몸체 + 빨강 코어. 보라색은 ULT 아이템 전용이 된다.
- **측정 기준:**
  - `npm --prefix app test` 통과
  - `npm --prefix app run build` 통과
  - `npm --prefix app run e2e` 12개 스위트 PASS
  - FPS 기준 유지

## Phases
| Phase | Status | Summary | Blueprint |
| :--- | :--- | :--- | :--- |
| P01 | `done` ✅ | 내구도·링 흐려짐·외형 → 장전 공격·통합 검증 (2 Tasks) | [P01](../phases/2026-12-05-defender-upgrade/P01-defender-upgrade/phase.md) |
