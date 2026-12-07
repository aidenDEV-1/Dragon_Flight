# Decisions: 돌진형 돌진 방식 원복

- Date: 2026-12-07
- Status: Confirmed

## D01. 돌진형 유도 방식
- **Chosen**: 직전 변경(2c9a5ec, ±45° 아래 콘 유도와 회피 시 낙하) **이전 방식**으로 되돌린다. 모든 단계에서 같다.
  - 생성 시 기체를 조준하고, 기체 30px 위(`stopSteerAboveMarginPx`)에 닿을 때까지 초당 1.2rad로 약하게 휜 뒤 직진으로 지나간다.
- **Rationale**: 사용자 요청("돌진 방법만 바꾸기 전 방식으로").
- 대체: [2026-12-07-early-ease](./2026-12-07-early-ease.md)의 **D04**만 대체한다.

## D02. 유지하는 것
- 2c9a5ec의 저격형 규칙(2차 보스 전에는 위에서만)과 `beforeSecondBoss`, `World.bossAlive()`는 그대로 둔다.
- 같은 계획의 나머지도 그대로다: Shift 궁극기, 기본형 체력 단계, 돌진형 체력 최대 2(`ENEMY_STATS.charger.maxHp`), Lv13 공격 속도.
