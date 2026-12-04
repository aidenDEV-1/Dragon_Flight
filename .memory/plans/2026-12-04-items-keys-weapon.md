# Plan: 부채꼴 3발 시작 · 키 변경 · 아이템 아이콘

## Goal
결정 문서 [2026-12-04-items-keys-weapon](../decisions/2026-12-04-items-keys-weapon.md)를 구현한다.
- **부채꼴 줄 수:** Lv9~13이 3·3·4·4·5줄이 된다. Lv10·12에서 피해(3.2/3.4)와 색(amber/orange)이 오른다.
- **조작 키:** 궁극기는 R, 대쉬는 Space로 바꾸고 Shift는 없앤다.
- **아이템:** 파워업·방패·체력이 28px 둥근 네모 아이콘이 되고 회전하지 않는다. 코인은 18px로 커진다.
- **아이템 자석·비중:** 아이템도 코인처럼 60px 안에서 끌려온다. 종류 비중은 P60/S15/H25(회복 > 방패)다.
- **측정 기준:**
  - `npm --prefix app test` 통과
  - `npm --prefix app run build` 통과
  - `npm --prefix app run e2e` 12개 스위트 모두 PASS

## Phases
| Phase | Status | Summary | Blueprint |
| :--- | :--- | :--- | :--- |
| P01 | `done` ✅ | 무기 Lv9~13 재조정 → 키 변경 → 아이템·코인 아이콘 → 아이템 자석·비중 (4 Tasks) | [P01](../phases/2026-12-04-items-keys-weapon/P01-items-keys-weapon/phase.md) |
