# Task: T01 1차 보스 55초 등장

## Status: done

## Goal
게임을 시작하면 1차 보스(포격함, 사이클 0)가 75초가 아니라 55초에 나온다. 2차 이후 보스는 그대로(처치 40초 뒤, 사이클 ≥ 1의 75초 표시). 사용자가 보스 피격 연출을 빨리 보기 위한 요청이다.

## Decision Summary
- [D01](../../../decisions/2026-12-10-boss-gore-spray.md). 사이클 0만 새 표시 `FIRST_BOSS_SPAWN_MS = 55_000`을 쓴다. `BOSS_SPAWN_IN_CYCLE_MS = 75_000`은 그대로(2차 이후 보스, `restartCycleAfterBoss`, 사이클 ≥ 1의 grace 창이 쓴다).
- 1차 보스전 압력 램프: 55초 1.0 → 110초 2.4(`BOSS_GRACE_END_IN_CYCLE_MS`, `FIRST_BOSS_CAP_PRESSURE` 그대로). 압력 곡선 `CURVE_POINTS`, `POST_BOSS`는 건드리지 않는다.

## Implementation

### I01. 난이도 로직

- Related Files:
  - `app/src/logic/difficulty.ts` :: `FIRST_BOSS_SPAWN_MS`, `bossSpawnMarkMs`, `isFirstBossFight`, `firstBossPressure` — modify
  - `app/src/logic/boss.ts` :: `shouldSpawnBoss` — modify
  - `app/src/logic/difficulty.ts` :: `restartCycleAfterBoss`, `inBossGrace`, `NEXT_BOSS_DELAY_MS` — read-only (75초 기준 그대로)
  - `app/src/scenes/GameScene.ts` 948행 근처 주석 "its boss (75s) comes 40s after this kill" — read-only(2차 이후라 맞음)

#### Details
- `difficulty.ts`, `BOSS_SPAWN_IN_CYCLE_MS` 줄 아래:
  ```ts
  /** The first boss (cycle 0) comes earlier than the cycle mark of later bosses (2026-12-10: 75s -> 55s). */
  export const FIRST_BOSS_SPAWN_MS = 55_000;

  /** In-cycle time at which this cycle's boss appears: cycle 0 = FIRST_BOSS_SPAWN_MS, later cycles = BOSS_SPAWN_IN_CYCLE_MS. */
  export function bossSpawnMarkMs(cycle: number): number {
    return cycle === 0 ? FIRST_BOSS_SPAWN_MS : BOSS_SPAWN_IN_CYCLE_MS;
  }
  ```
- `isFirstBossFight`: `ct.inCycleMs >= BOSS_SPAWN_IN_CYCLE_MS` → `ct.inCycleMs >= FIRST_BOSS_SPAWN_MS`.
- `firstBossPressure`: `span = BOSS_GRACE_END_IN_CYCLE_MS - FIRST_BOSS_SPAWN_MS`(55 000), `t = (inCycleMs - FIRST_BOSS_SPAWN_MS) / span` (clamp 0..1 그대로). 주석 "ramps from BOSS_FIGHT_PRESSURE (at 55s) to …"로 갱신. `FIRST_BOSS_CAP_PRESSURE` 위 주석도 "(first boss only, from its 55s spawn)"로.
- `inBossGrace`는 바꾸지 않는다(사이클 0 보스는 `isFirstBossFight`가 먼저 잡는다; 사이클 ≥ 1 전용).
- `NEXT_BOSS_DELAY_MS` 주석 "(the first boss still comes at 75s)" → "(the first boss comes at FIRST_BOSS_SPAWN_MS)".
- `boss.ts` `shouldSpawnBoss`:
  ```ts
  /** True when the cycle time crosses its boss mark (cycle 0: 55s, later: 75s) this frame and no boss is alive. */
  export function shouldSpawnBoss(a: CycleTime, b: CycleTime, bossAlive: boolean): boolean {
    if (bossAlive) return false;
    const mark = bossSpawnMarkMs(b.cycle);
    if (a.cycle === b.cycle) return a.inCycleMs < mark && b.inCycleMs >= mark;
    return b.inCycleMs >= mark;
  }
  ```
  import를 `import { bossSpawnMarkMs, type CycleTime } from './difficulty';`로(`BOSS_SPAWN_IN_CYCLE_MS`를 더 안 쓰면 빼서 lint/tsc unused 오류 방지).

### I02. 유닛 테스트

- Related Files:
  - `app/test/logic/boss.test.ts` :: `describe('shouldSpawnBoss')` — modify
  - `app/test/logic/difficulty.test.ts` :: `getPressure` 'ramps the first boss fight…' — modify

#### Details
- boss.test.ts 첫 it: 제목 "fires when crossing 55s in cycle 0 and 75s in later cycles". 기대값:
  - `toCycleTime(54_990) → toCycleTime(55_005)`, 보스 없음 → true
  - `55_005 → 55_020` → false; `54_990 → 55_005`, 보스 있음 → false
  - 사이클 0의 75초 통과 `74_990 → 75_005` → **false**(새 회귀 방지 케이스)
  - `254_990 → 255_010`(사이클 1, 75초) → true 그대로
  - `10_000 → 76_000` → true 그대로(55초도 지남)
- 두 번째 it(`{cycle 1, 74_990}→{cycle 1, 75_005}` true, 사이클 0→1 경계 0초 false) 그대로.
- difficulty.test.ts 첫 보스 램프: 제목 "from 1.0 at 55s to 2.4 by 110s". `getPressure(toCycleTime(55_000), boss)` → 1.0, `toCycleTime(82_500)` → 1.7(중간), 110 000 → 2.4, 150 000 → 2.4, noBoss 150 000 → 3.0, `firstBossPressure(0)` 1.0, `(999_999)` 2.4. 추가: `bossSpawnMarkMs(0) === 55_000`, `bossSpawnMarkMs(1) === 75_000` (import 추가).
- 'keeps the old grace window for later bosses'는 그대로 통과해야 한다.

### I03. e2e 시간 맞춤 (사이클 0에서 75초를 지나게 해서 1차 보스를 부르던 곳)

- Related Files (모두 modify):
  - `app/e2e/lib.mjs` — `setTime` 주석: "pass a value just below the boss mark (cycle 0: 55s, later: 75s)".
  - `app/e2e/combat.mjs`
    - 3번: `setTime(t, 74500, 74000)` → `setTime(t, 54500, 54000)`, 체크 문구 "3 boss appears at 55s", 주석 "// 3. boss at 55s".
    - 4번: 100초 압력 기대 2.0 → 2.145(`1 + 1.4 * 45 / 55`), 문구 "(2.15 at 100s)". 112초 2.4 그대로.
    - 2번 `seenAt(52000, 20000)`은 실제 시간 20초 동안 55초를 지나 1차 보스가 나오고, 보스전엔 normal/charger만 나와 sniper 확인이 깨진다. `seenAt`에 세 번째 인자 `noBoss = false` 추가: true면 감시 동안 `s.__origSpawnBoss = s.spawnBoss; s.spawnBoss = () => {};` 하고 끝에 되돌린다. `u60 = await seenAt(52000, 20000, true)`, 주석 "52–72s: sniper unlocked, boss spawning held off".
    - 1번 주석 "so the 75s crossing" → "so the boss mark is not crossed".
  - `app/e2e/boss-cycle.mjs` — 두 곳 `setTime(t, 74500, 74000)` → `setTime(t, 54500, 54000)`. 1행 주석 "the first boss at 55s". 나머지(35초 재시작, 40초 뒤 2차, 4.05, 4.0, 180초 넘어 2.4 유지)는 그대로.
  - `app/e2e/boss-gunship.mjs`
    - 1행 주석 "55s spawn"; 5행 `elapsedMs = 74500` → `54500`; 8행 문구 "boss appears at 55s".
    - 28행: `Math.abs(p1.p - 2.0)` → `Math.abs(p1.p - 2.145)`, 문구 "(2.15 at 100s)".
  - `app/e2e/coins.mjs` 59행, `app/e2e/effects.mjs` 84행: `setTime(t, 74900, 74800)` → `setTime(t, 54900, 54800)`.
  - `app/e2e/finale.mjs` 7행: 같은 변경, 주석 "the boss comes at the cycle-0 mark (55s)" (bossesDefeated = 2라 이 보스가 3번째).
  - `app/e2e/ultimate.mjs` 14행: `s.run.elapsedMs = 60000`만 바꾸면 55초를 지나 보스가 나온다. `import { open, OUT, setTime } from './lib.mjs'`로 바꾸고 `await setTime(t, 60000); await t.game((s) => { s.run.health.invincibleUntilMs = 1e12; return 1; });`로 교체(이전 프레임도 60초 → 표시를 지나지 않음).
- 그대로인 곳: `boss-fortress.mjs`(254 500 = 사이클 1의 74.5초 → 75초 표시), `enemies.mjs`(40·100초로 setTime, 40초 시작 12초 감시 = 52초까지), `mines.mjs`(125초 setTime).

#### 함정
- `shouldSpawnBoss`는 a, b가 다른 사이클이면 b의 표시만 본다. 사이클 0 → 1로 넘어가는 경우 표시는 75초여야 한다(`bossSpawnMarkMs(b.cycle)`). `a.cycle`을 쓰면 2차 보스가 사이클 1의 55초에 나와 처치 뒤 40초 규칙이 20초로 깨진다.
- `restartCycleAfterBoss`의 `BOSS_SPAWN_IN_CYCLE_MS`를 바꾸면 안 된다(처치 뒤 40초 = 75 − 35).
- 실제 시간으로 오래 도는 다른 e2e도 시작 55초 뒤면 보스를 만난다. 전체 e2e에서 새로 깨지는 묶음이 있으면 같은 방식(setTime으로 이전 프레임도 같이 옮기거나 `spawnBoss` 잠시 막기)으로 고친다.

## Acceptance Criteria
- [ ] 새 게임에서 55초 프레임에 포격함 보스가 나온다(사이클 0, 75초 아님).
- [ ] 1차 처치 뒤 2차 보스는 그대로 40초 뒤, 압력 일정(2초 1.0 → 3.8→4.3, 2차 4.0) 그대로.
- [ ] 1차 보스전 압력: 55초 1.0, 82.5초 1.7, 110초 이후 2.4.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; cd app && npx tsc --noEmit && npx vitest run` — 전부 통과.
- dev 서버(5180) 떠 있는 상태에서 `node app/e2e/run-all.mjs` — "all suites passed" (특히 combat, boss-cycle, boss-gunship, coins, effects, finale, ultimate).
- 결과 이미지: 새 게임 시작 뒤 실제 시간으로 기다려 보스가 나오는 순간 스크린샷(`design-assets/first-boss-55s-t01.png`, 화면 위에 elapsedMs 표시) — 55초 근처임을 확인하고 `open`.

## Commit Message
```text
feat(boss): the first boss comes at 55s instead of 75s

Plan: 2026-12-10-boss-gore-spray
Phase: P01-boss-gore-spray
Task: T01-first-boss-55s

- Cycle 0 uses its own boss mark (55s); later bosses keep the 75s mark,
  so the 40s gap after a kill is unchanged
- The first boss pressure ramp starts at 55s and still reaches 2.4 at 110s
- Unit tests and e2e jumps moved to the new mark
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending

## 실행 중 바뀐 점
- `app/e2e/combat.mjs` 12번(보너스 타이머) 체크도 사이클 0의 75초로 보스를 부르고 있어 `setTime(t, 54900, 54800)`으로 바꿨다(청사진 목록에 없던 곳).
- 결과: 보스가 55.01초에 등장(`design-assets/first-boss-55s-t01.png`).
