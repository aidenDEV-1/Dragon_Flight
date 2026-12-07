# Task: T02 가로 이동·대시 1.2배 · 적 스폰 간격 ×480/576

## Status: done

## Goal
576×768 판에서도 예전 480×800 판과 비슷하게 느껴지게 한다(사용자 요청: "적 밀도와 이동도 지금과 비슷하게").
- **기체 가로 이동:** 300 → 360px/s. 가로 대시는 0.1초에 120 → 144px. 세로는 그대로다. 가로 횡단 시간이 1.9초에서 예전처럼 1.6초가 된다.
- **적 밀도:** 일반 스폰 간격 ×480/576(≈ 0.833). 가로 1px당 적 수가 예전과 같아진다.

## Decision Summary
- **D02(2026-12-07):** 세로 이동 300px/s와 세로 대시 120px는 그대로다. 판 높이가 거의 같기 때문이다(800 → 768).
  - 대각선 이동은 지금처럼 각 축을 √2로 나눈 뒤 축별 속도를 곱한다. 그래서 대각선은 살짝 가로로 눌린 모양이 된다(의도).
- **D03:** 스폰 간격의 하한(220ms)도 같은 비율로 줄인다(≈ 183ms). 적 속도·체력·탄속·발사 간격, 보스 소환, 요새 드론 간격(`DRONE.spawnIntervalMs`), 보너스 아이템 간격은 그대로다.
- 비율의 기준 폭 480을 상수 `REFERENCE_FIELD_WIDTH`로 남겨 둔다. 나중에 폭을 또 바꾸면 자동으로 따라간다.

## Implementation

### I01. 이동 · 대시
- Related Files:
  - `app/src/scenes/GameScene.ts` :: `PLAYER_SPEED`, 이동 처리(`setVelocity(x * PLAYER_SPEED, y * PLAYER_SPEED)`), 대시 처리(`setVelocity(dash.dirX * DASH_SPEED, dash.dirY * DASH_SPEED)`); modify
  - `app/src/logic/dash.ts` :: `DASH`, `DASH_SPEED`, `DASH_SPEED_X`(신규); modify
#### Details
- `GameScene.ts` 상수:
  ```ts
  /** px/s; horizontal is 1.2x so crossing the 576px field takes as long as the old 480px one */
  const PLAYER_SPEED_X = 360;
  const PLAYER_SPEED_Y = 300;
  ```
  - `const PLAYER_SPEED = 300; // px/s`를 위 두 줄로 바꾼다.
  - 이동 처리: `this.player.setVelocity(x * PLAYER_SPEED, y * PLAYER_SPEED);` → `this.player.setVelocity(x * PLAYER_SPEED_X, y * PLAYER_SPEED_Y);`
  - `grep -n "PLAYER_SPEED\b" app/src`로 다른 사용처가 없는지 확인한다(있으면 축에 맞게 바꾼다).
- `dash.ts`:
  ```ts
  /** distancePx = vertical; horizontal dashes go distanceXPx (1.2x, matching the wider field) */
  export const DASH = { distancePx: 120, distanceXPx: 144, durationMs: 100, cooldownMs: 3000, invincibleMs: 100 } as const;
  export const DASH_SPEED = (DASH.distancePx * 1000) / DASH.durationMs; // 1200 px/s (vertical)
  export const DASH_SPEED_X = (DASH.distanceXPx * 1000) / DASH.durationMs; // 1440 px/s (horizontal)
  ```
- `GameScene` 대시 처리: `this.player.setVelocity(dash.dirX * DASH_SPEED, dash.dirY * DASH_SPEED);` → `this.player.setVelocity(dash.dirX * DASH_SPEED_X, dash.dirY * DASH_SPEED);`
  - import에 `DASH_SPEED_X`를 추가한다(`import { DASH, DASH_SPEED, DASH_SPEED_X, isDashing, tryStartDash } from '../logic/dash';`).
  - 대시 잔상·벽 충돌(`checkDashBump`)은 속도와 무관하게 동작하므로 고치지 않는다.

### I02. 스폰 간격
- Related Files:
  - `app/src/logic/difficulty.ts` :: `REFERENCE_FIELD_WIDTH`, `SPAWN_WIDTH_SCALE`(신규), `paramsFromPressure`; modify
#### Details
- import: `import { GAME_WIDTH } from '../config/constants';`(phaser를 쓰지 않는 순수 파일이라 logic에서 import해도 된다. `mines.ts`·`boss.ts`도 이미 쓴다.)
- 상수(`PARAM_LIMITS` 위):
  ```ts
  /** field width the spawn pacing was tuned for */
  export const REFERENCE_FIELD_WIDTH = 480;
  /** wider field → proportionally more frequent spawns, so enemies per pixel of width stay the same (576px: ×0.833) */
  export const SPAWN_WIDTH_SCALE = REFERENCE_FIELD_WIDTH / GAME_WIDTH;
  ```
- `paramsFromPressure`의 `spawnIntervalMs` 줄:
  - 현재: `spawnIntervalMs: Math.max(PARAM_LIMITS.minSpawnIntervalMs, Math.round(1300 - 230 * p)),`
  - 변경: `spawnIntervalMs: Math.round(Math.max(PARAM_LIMITS.minSpawnIntervalMs, 1300 - 230 * p) * SPAWN_WIDTH_SCALE),`
  - 반올림은 곱한 뒤 한 번만 한다.
  - `PARAM_LIMITS.minSpawnIntervalMs`(220)는 "480px 기준 하한"이라는 의미로 그대로 둔다. 실제 하한은 `round(220 × 0.8333) = 183`이다.
- `DifficultyParams.spawnIntervalMs` 주석 `/** ms between spawn events */` → `/** ms between spawn events (already scaled to the field width) */`

### I03. 테스트 · e2e · 문서
- Related Files:
  - `app/test/logic/difficulty.test.ts` :: `describe('paramsFromPressure')`; modify
    - `maps the starting pressure`: `spawnIntervalMs: 1208` → `1007`(1208 × 480/576 = 1006.67 → 1007). 나머지 필드는 그대로다.
    - `caps every value`: `expect(p.spawnIntervalMs).toBe(PARAM_LIMITS.minSpawnIntervalMs);` → `toBe(Math.round(PARAM_LIMITS.minSpawnIntervalMs * SPAWN_WIDTH_SCALE));`(= 183). import에 `SPAWN_WIDTH_SCALE`를 추가한다.
    - 새 케이스 `scales spawn pacing to the field width`: `expect(SPAWN_WIDTH_SCALE).toBeCloseTo(480 / 576, 6);`
    - `spawnIntervalMs`를 기대하는 다른 테스트가 있으면 같은 방식으로 고친다(`grep -n "spawnIntervalMs" app/test`).
  - `app/test/logic/dash.test.ts`(추가): `DASH_SPEED_X === 1440`, `DASH_SPEED === 1200`
  - `app/e2e/dash.mjs`; modify
    - 1행 주석 `// Space dash: 120px over 0.1s` → `// Space dash: 144px sideways (120px vertical) over 0.1s`
    - 27행 체크: `'dash slides ~120px with ~0.1s invincibility'` → `'dash slides ~144px sideways with ~0.1s invincibility'`, 범위 `x1 - x0 >= 100 && x1 - x0 <= 180` → `>= 130 && <= 220`
      - 측정값에는 대시 144px와, 오른쪽 키를 누른 채 150ms 기다리는 동안의 걷기 이동(360px/s × 최대 약 0.15초 ≈ 54px)이 함께 들어간다.
  - 전체 e2e에서 스폰 수에 기대는 체크(무작위 흔들림: combat "2 unlock schedule"·"7 ultimate", mines "all ship kinds appear", weapon-powerups "Lv1 shot count", enemies "40s has charger"·"100s has defender")가 실패하면 해당 스위트를 다시 돌려 확인한다.
    - 스폰이 늘어 일관되게 실패하면 기대값이 스폰 간격 1208ms 같은 옛 숫자에 묶여 있는지 확인하고 고친다.
  - `README.md`; modify
    - 조작 표의 이동 줄에 가로 이동 속도가 적혀 있으면 갱신한다(`grep -n "300\|대시\|120px" README.md`).
    - 대시 설명에 `120px`가 있으면 `가로 144px·세로 120px`로 바꾼다.
    - `- **화면**: 3:4 세로형(게임 좌표 576×768), 창 크기에 맞춰 확대` 뒤에 `(넓어진 폭에 맞춰 가로 이동·대시 1.2배, 적 스폰 1.2배 자주)`를 덧붙인다.

## Acceptance Criteria
- [ ] 기체가 가로로 360px/s, 세로로 300px/s로 움직이고, 가로 대시는 144px, 세로 대시는 120px다.
- [ ] 일반 스폰 간격이 예전 값 ×480/576이다(압박 0.4: 1208 → 1007ms, 하한 183ms).
- [ ] e2e 12개 스위트 PASS, FPS ≥ 55.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180, 수정 후 몇 초 대기) `node app/e2e/run-all.mjs > <scratchpad>/e2e-all.log 2>&1`(백그라운드) — `all suites passed`

## Commit Message
```text
feat(feel): faster sideways movement and denser spawns for the wider field

Plan: 2026-12-07-wide-feel
Phase: P01-wide-feel
Task: T02-move-density

- horizontal speed 360 px/s and 144px dashes (vertical unchanged), so crossing the field feels the same
- spawn interval x 480/576 so enemies per pixel of width match the old 480px field
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: 655094f
