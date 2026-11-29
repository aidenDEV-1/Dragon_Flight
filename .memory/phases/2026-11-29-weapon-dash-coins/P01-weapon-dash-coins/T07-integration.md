# Task: T07 통합 e2e·FPS·README

## Status: pending

## Goal
T01–T06 결과를 한 번에 검증한다. 새 스위트(dash, coins)를 `run-all` 에 등록하고, Lv21 + 펫 + 보스 FINAL 탄막 + 코인 30개 상황에서 FPS ≥ 55 를 확인한 뒤, README 조작법·게임 규칙을 새 내용으로 갱신한다.

## Decision Summary
- D08: 랭킹·로그인·상점 제외. 점수 공식 불변 확인.
- 문서 갱신은 README 한 곳(사용자용). 결정 문서는 이미 갱신됨.

## Implementation

### I01. e2e 등록·통합 시나리오
- Related Files:
  - `app/e2e/run-all.mjs` :: `suites`; modify — `['weapon-powerups', 'ultimate', 'enemies', 'sniper', 'mines', 'boss-gunship', 'boss-fortress', 'boss-cycle', 'dash', 'coins', 'combat']`
  - `app/e2e/combat.mjs`; modify
#### Details
- combat.mjs 마지막에 통합 체크 추가:
  1. `powerLevel=21`, 보스 FINAL 강제(`s.boss.health = {...hp: max*0.2}`), 플레이어 무적, 10초 동안 1초마다 `loop.actualFps` 샘플 → 최소 ≥ 55(`'Lv21+pet+FINAL fps'`).
  2. 그 중 Shift 대쉬 1회 → 페이지 에러 없음.
  3. 보스 처치 → 코인 ≥ 20 생성, 2초 후 플레이어 근처로 이동해 `run.coins` 증가(플레이어를 보스 위치 근처로 이동시켜 자석 범위 진입).
  4. 점수 불변 확인: GameOver 진입 후 표시 점수 == `kills + floor(survivalMs/1000)*10`.

### I02. README
- Related Files:
  - `README.md` :: `## 조작`, `## 게임 규칙`; modify
#### Details
- 조작 표에 행 추가: `| Shift | 대쉬 (이동 방향으로 120px, 쿨타임 3초, 0.1초 무적. 방향키를 누른 상태에서만) |`
- 게임 규칙:
  - 저격형 줄 끝에 "**어떤 공격으로도 제거되지 않음 — 피해서 대응**" 추가, "처치" 언급 제거.
  - 파워업 줄을 교체: `P 공격(무기 1→21단계, 모든 탄은 직진: 1~5줄 → 굵은 탄(6~8) → 관통 초승달 1~5줄(9~13) → 색 강화(14~16) → 펫 유도탄 1~5발(17~21), 21단계에서 또 먹으면 5초 연사 가속)`. 드롭 문구에 "적 처치 12% + 15~20초마다 보너스(보스전 8~12초)" 반영.
  - 신규 줄: `**코인**: 일반 적 30% 1개, 돌진형·방어형 2개, 보스 30개. 가까이 가면 끌려옴. 게임오버 화면에 이번 판/보유 코인 표시(브라우저에 저장, 점수에는 미포함).`
  - 궁극기 줄: "화면의 일반 적 전멸" → "화면의 적 전멸(저격형 제외)".

## Acceptance Criteria
- [ ] `npm --prefix app run e2e` 11개 스위트 전부 PASS
- [ ] 통합 FPS 최소 ≥ 55
- [ ] README 조작·규칙이 실제 동작과 일치

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버) `npm --prefix app run e2e` — `all suites passed`
- 스크린샷 `app/e2e/out/` 의 weapon lv·dash-bump·coins 육안 확인

## Commit Message
```text
test(e2e): register dash and coin suites and document the new rules

Plan: 2026-11-29-weapon-dash-coins
Phase: P01-weapon-dash-coins
Task: T07-integration

- run-all covers dash and coins; combat adds a Lv21+pet+FINAL fps check
- README documents Shift dash, the 21-level weapon, immune snipers, coins and bonus drops
```

## Progress
- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending
