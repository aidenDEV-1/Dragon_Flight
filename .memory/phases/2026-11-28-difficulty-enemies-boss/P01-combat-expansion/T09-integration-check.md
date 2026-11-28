# Task: T09 통합 브라우저 검증 · FPS · README 갱신

## Status: done

## Goal
T01~T08 이 합쳐진 상태에서 한 판 전체 흐름(0~180초 + 2주기 보스)이 결정 문서대로 동작하는지 브라우저로 자동 확인하고, 성능(60 FPS)을 측정하며, README 에 새 조작법·게임 규칙을 반영한다. 발견된 버그는 이 Task 에서 수정한다(새 기능 추가 금지).

## Decision Summary
- D19: 화면 동작은 playwright-core + 설치된 Chrome(`/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`) 으로 개발 모드 `window.__SKY_GAME__` 훅을 통해 확인(검증 스크립트는 scratchpad 에 두고 저장소에는 커밋하지 않음 — 이전 계획과 동일 관례).
- D18: 60 FPS 목표.

## Implementation

### I01. 자동 확인 시나리오

- Related Files:
  - (scratchpad) `e2e/combat.mjs` — 저장소 밖; new
  - `app/src/**` — 시나리오에서 발견된 버그 수정 시에만; modify

#### Details
- 준비: `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"`, `npm run dev`(백그라운드) → `http://localhost:5180`. scratchpad 의 `e2e/` 에 `playwright-core@1` 설치(이미 있으면 재사용).
- 시나리오(각 항목 PASS/FAIL 출력, 하나라도 FAIL 이면 exit 1). 게임 상태 접근은 `const s = __SKY_GAME__.scene.getScene('Game')`. 관찰 중 사망 방지를 위해 필요한 구간에서 `s.run.health.invincibleUntilMs = 1e12`.
  1. **곡선**: `s.run.elapsedMs` 를 0/30/60/100(보스 없음)/135/180초로 설정 후 1프레임 뒤 `s.diff.pressure` ≈ 0.4/1.0/1.6/2.2/1.8/3.8(=0.4+3.4, 다음 주기 시작 — 끊김 없음) (±0.05)
  2. **해금**: 10초 이상 관찰 구간별로 활성 적 `state.kind` 수집 — 20초대 normal 만, 40초대 charger 포함, 60초대 sniper 포함, 125초대 mine 경고(`s.hazards` 내부 지뢰 수 > 0) 발생
  3. **보스 등장**: `elapsedMs = 74_500` → 1초 내 `s.boss !== null`, `s.boss.kind === 'A'`, BossBar visible, HUD `setTopOffset` 적용(`s.hud` 의 hp 텍스트 y ≥ 40)
  4. **보스 유예**: 보스 생존 중 `elapsedMs = 100_000` → `s.diff.pressure ≈ 1.0`; `112_000` → `≈ 2.44`(90~120 보간: 2.0 + 0.6 × 22/30)
  5. **페이즈**: `s.boss.health.hp` 를 `maxHp*0.61` 로 두고 탄 명중 대기 → phase `P2`; `0.26` → `FINAL`; 페이즈 전환 직후 1초 무적(hp 감소 없음)
  6. **처치 보상**: `hp = 1` 로 두고 명중 대기 → `s.boss === null`, `run.kills` 가 이전 + 5000 이상, BossBar 숨김
  7. **궁극기**: `run.ultGauge = 100` → `keyboard.press('Space')` → 화면 적 0, 게이지 0, `health.invincibleUntilMs > elapsed`; 보스 있을 때는 hp 가 maxHp 의 10% 감소
  8. **무기 Lv20**: `run.powerLevel = 20` → 1회 발사 후 활성 플레이어 탄이 18의 배수로 증가, 파워업 P 강제 획득(`dropPowerup` 대신 `onPlayerGetPowerup` 경로) 시 `rapidFireUntilMs` 설정
  9. **보스 B**: 1주기 보스를 처치한 뒤 `elapsedMs = 254_500` → `s.boss.kind === 'B'`, 3초 내 예고선→빔 발생
  10. **FPS**: Lv20 + 보스 A FINAL(hp 20%) + 무적으로 30초 유지 → `__SKY_GAME__.loop.actualFps` 30초 평균 ≥ 55, 최저 ≥ 45 기록
  11. **회귀**: ESC 일시정지 중 `elapsedMs`·보스 타이머 정지, 재개 후 정상; Enter 재시작 시 `s.boss === null`, powerLevel 1, ultGauge 0; 페이지 오류(`pageerror`) 없음

### I02. README 갱신

- Related Files:
  - `README.md` :: `## 조작`, `## 게임 규칙` 섹션 추가; modify

#### Details
- 조작: 이동 방향키/WASD, 궁극기 Space(게이지 100%), 일시정지 ESC, 시작/재시작 Enter.
- 규칙 요약: 3분 주기 난이도(75초 보스, 135초 숨 고르기, 주기마다 강화), 적 5종 한 줄 설명, 보스 2종 교대·처치 시 처치 수 +5000, 파워업 P/S/H 와 무기 20단계, 점수 = 처치 수 + 생존 초 × 10.
- 밸런스 상수 위치 안내: `app/src/logic/difficulty.ts`, `weapon.ts`, `powerups.ts`, `ultimate.ts`, `enemyStats.ts`, `mines.ts`, `boss.ts`, `entities/bossA.ts`, `entities/bossB.ts`.

## Execution Notes (2026-11-28)
- 통합 시나리오 11개 전부 PASS: 곡선 0.40/1.00/1.60/2.20/1.81/3.80, 해금(20s normal / 40s +charger / 60s +sniper / 125s 지뢰), 75초 보스 A·바·HUD 오프셋, 유예 1.0→112초 2.44, P2/FINAL 전환+1초 무적, 궁극기(화면 적 0·보스 −10%·무적 1.47s), 처치 +5000, Lv20 18발·연사 가속, 2주기 요새 레이저, Lv20+FINAL 30초 FPS 평균 60.5(최저 60), 일시정지 시 시간·보스 타이머 정지·재시작 초기화, 페이지 오류 없음.
- README: 조작·게임 규칙·밸런스 상수 위치 추가. 기존 "로컬 실행" 안내가 로컬 전용 모드 전환(`npm run dev` = Vite 단독, `dev:full` = 전체)과 달라 함께 정정.
- 검증 스크립트는 scratchpad `e2e/combat.mjs`(+ `c02`~`c08`)에 있고 저장소에는 커밋하지 않음.

## Acceptance Criteria
- [ ] I01 시나리오 11개 전부 PASS (실행 결과를 커밋 메시지 본문이 아닌 Task 문서 Execution Notes 에 기록)
- [ ] FPS 평균 ≥ 55
- [ ] README 반영
- [ ] `npm --prefix app test` / `typecheck` / `build` 통과

## Validation
- `node <scratchpad>/e2e/combat.mjs` — 전 항목 PASS
- `npm --prefix app test && npm --prefix app run typecheck && npm --prefix app run build`

## Commit Message
```text
docs(game): document controls and combat rules after integration check

Plan: 2026-11-28-difficulty-enemies-boss
Phase: P01-combat-expansion
Task: T09-integration-check

- verify curve, unlocks, bosses, phases, ultimate, weapon levels and FPS in the browser
- document controls (Space ultimate) and where balance constants live
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
