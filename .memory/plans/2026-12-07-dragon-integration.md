# Plan: 드래곤 캐릭터 적용 · 판정 · 보스 간격과 점수 · 펫 · 사방 저격

## Goal
아래 두 결정 문서를 구현한다.
- [2026-12-05-dragon-assets](../decisions/2026-12-05-dragon-assets.md)
- [2026-12-07-dragon-hitbox-boss-pace](../decisions/2026-12-07-dragon-hitbox-boss-pace.md)

구현할 내용은 다음과 같다.
- **기체:** 보라 드래곤 날갯짓 4프레임(높이 56px), 판정은 머리 폭 8px 사다리꼴
- **탄:** Lv1~8은 캡슐 브레스, Lv9 이후는 보라 브레스(그림만 교체, 수치 불변)
- **궁극기:** 용 불꽃이 솟구치는 연출
- **요새 모브:** 라임 그린으로 색 변경
- **펫:** 위로만 평행 사격
- **보스:** 1차 이후 모든 보스는 처치 40초 뒤 등장. 보스 사이 난이도는 처치 시각 기준 일정(1.0 → 3.0 → 3.8 → 4.7, 보스전 4.2, 3차부터 +0.8/보스). 보스 점수 = 피해×10 + n번째 처치×5000
- **저격형:** 레이저 저격형은 화면 끝 24px 안쪽에 멈추고, 1차 처치 후에는 사방에서 나와 기체를 조준
- **측정 기준:**
  - `npm --prefix app test`, `npm --prefix api test`, `npm --prefix app run build` 통과
  - `npm --prefix app run e2e` 12개 스위트 PASS
  - FPS 기준 유지

## Phases
| Phase | Status | Summary | Blueprint |
| :--- | :--- | :--- | :--- |
| P01 | `done` | 에셋 파이프라인·드래곤·판정 → 브레스 탄·모브 색 → 궁극기 용 불꽃 → 펫 위로 → 사방 저격 → 보스 간격·점수·통합 검증 (6 Tasks) | [P01](../phases/2026-12-07-dragon-integration/P01-dragon-integration/phase.md) |
