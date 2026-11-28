# Task: T01 3분 주기 난이도 곡선으로 교체

## Status: pending

## Goal
`app/src/logic/difficulty.ts` 의 단순 증가 공식(`getDifficulty(elapsedMs)`)을 **그래프 기반 압박(pressure) 곡선**으로 교체한다. 보스 유예(75~110초)·주기 반복 강화·적 유형 해금/가중치 규칙까지 이 파일의 순수 함수로 확정해, 이후 Task(T04~T08)가 이 함수만 호출하면 되게 한다. 이 Task 에서는 아직 보스가 없으므로 GameScene 은 `bossAlive: false` 로 호출하고, 적은 기존 1종(일반형)만 스폰한다.

## Decision Summary
- D01 그래프(0~180초) 선형 보간, D02 보스 생존 시 75~110초 압박 1.0 유예, D03 180초 주기 반복 + 회차마다 압박 +3.4(주기 경계에서 값이 이어지도록 — 사용자 지정), D04 유형 해금 순서, D05 압박→수치 변환식.
- 규칙 파일은 **Phaser import 금지**(Vitest node 환경).

## Implementation

### I01. 곡선·주기·유예

- Related Files:
  - `app/src/logic/difficulty.ts` :: 전체 — 기존 `getDifficulty`/`DIFFICULTY_LIMITS` 삭제 후 아래 API 로 **재작성**; modify

#### Details
- **Signatures & Types**:
  ```ts
  // Pure rules: must not import phaser.
  export const CYCLE_MS = 180_000;
  /** [secondsInCycle, pressure] — read from the user's graph (grid step = 1.0) */
  export const CURVE_POINTS: ReadonlyArray<readonly [number, number]> = [
    [0, 0.4], [30, 1.0], [60, 1.6], [75, 1.0], [90, 2.0],
    [120, 2.6], [135, 1.8], [150, 3.0], [180, 3.8],
  ];
  export const CYCLE_PRESSURE_STEP = 3.4; // = 3.8 - 0.4: each cycle continues from the previous cycle's end value
  export const BOSS_SPAWN_IN_CYCLE_MS = 75_000;
  export const BOSS_GRACE_END_IN_CYCLE_MS = 110_000;
  export const BOSS_FIGHT_PRESSURE = 1.0;

  export interface CycleTime { cycle: number; inCycleMs: number }
  export interface DifficultyContext { bossAlive: boolean }

  export function toCycleTime(elapsedMs: number): CycleTime;
  export function curvePressure(secondsInCycle: number): number;
  export function getPressure(elapsedMs: number, ctx: DifficultyContext): number;
  ```
- **Logic**:
  1. `toCycleTime`: `ms = max(0, isFinite(elapsedMs) ? elapsedMs : 0)`; `cycle = floor(ms / CYCLE_MS)`; `inCycleMs = ms - cycle * CYCLE_MS`.
  2. `curvePressure(s)`: `s` 를 `[0, 180]` 로 clamp. `CURVE_POINTS` 에서 `s` 를 포함하는 구간 `[a, b]` 를 찾아 선형 보간 `pa + (pb - pa) * (s - sa) / (sb - sa)`. 정확히 점 위면 그 값.
  3. `getPressure`:
     - `{ cycle, inCycleMs } = toCycleTime(elapsedMs)`; `bonus = CYCLE_PRESSURE_STEP * cycle`
     - `ctx.bossAlive && inCycleMs >= BOSS_SPAWN_IN_CYCLE_MS && inCycleMs < BOSS_GRACE_END_IN_CYCLE_MS` → `BOSS_FIGHT_PRESSURE + bonus`
     - 그 외 → `curvePressure(inCycleMs / 1000) + bonus`

### I02. 압박 → 실제 수치

- Related Files:
  - `app/src/logic/difficulty.ts` :: `DifficultyParams`, `PARAM_LIMITS`, `paramsFromPressure`, `getDifficulty`; modify

#### Details
- ```ts
  export interface DifficultyParams {
    pressure: number;
    spawnIntervalMs: number;     // ms between spawn events
    baseEnemyHp: number;         // normal-type HP; other kinds multiply (T04)
    enemySpeed: number;          // px/s
    enemyBulletSpeed: number;    // px/s
    enemyFireIntervalMs: number; // ms between shots per enemy
  }
  export const PARAM_LIMITS = {
    minSpawnIntervalMs: 220, maxEnemyHp: 10, maxEnemySpeed: 320,
    maxEnemyBulletSpeed: 420, minEnemyFireIntervalMs: 900,
  } as const;

  export function paramsFromPressure(p: number): DifficultyParams;
  /** convenience: paramsFromPressure(getPressure(elapsedMs, ctx)) */
  export function getDifficulty(elapsedMs: number, ctx: DifficultyContext): DifficultyParams;
  ```
- 공식(`p` 는 그대로 사용, 음수/NaN 은 0):
  - `spawnIntervalMs = max(220, round(1300 - 230 * p))`
  - `baseEnemyHp = min(10, 1 + floor(p))`
  - `enemySpeed = min(320, 110 + 35 * p)`
  - `enemyBulletSpeed = min(420, 170 + 45 * p)`
  - `enemyFireIntervalMs = max(900, round(2600 - 300 * p))`

### I03. 적 유형 해금·가중치·선택

- Related Files:
  - `app/src/logic/difficulty.ts` :: `EnemyKind`, `ENEMY_KINDS`, `UNLOCK_AT_MS`, `unlockedKinds`, `kindWeights`, `pickKind`; modify

#### Details
- ```ts
  export type EnemyKind = 'normal' | 'charger' | 'sniper' | 'defender' | 'mine';
  export const ENEMY_KINDS: readonly EnemyKind[] = ['normal', 'charger', 'sniper', 'defender', 'mine'];
  /** cycle 0 unlock times (in-cycle ms). defender has an extra boss rule. */
  export const UNLOCK_AT_MS = { normal: 0, charger: 30_000, sniper: 50_000, defender: 90_000, mine: 120_000 } as const;

  export function unlockedKinds(elapsedMs: number, ctx: DifficultyContext): EnemyKind[];
  export function kindWeights(pressure: number, unlocked: readonly EnemyKind[]): Record<EnemyKind, number>;
  /** random ∈ [0,1). Returns 'normal' if every weight is 0. */
  export function pickKind(weights: Record<EnemyKind, number>, random: number): EnemyKind;
  ```
- `unlockedKinds`:
  1. `{cycle, inCycleMs}`. `cycle >= 1` 이면 5종 전부. `cycle === 0` 이면:
     - normal: 항상 / charger: `inCycleMs >= 30_000` / sniper: `>= 50_000` / mine: `>= 120_000`
     - defender: `(inCycleMs >= 90_000 && !ctx.bossAlive) || inCycleMs >= 110_000`
  2. **보스전 제한**(모든 cycle): `ctx.bossAlive && inCycleMs >= 75_000 && inCycleMs < 110_000` 이면 결과를 `normal`·`charger` 로만 제한(교집합).
  3. 반환 순서는 `ENEMY_KINDS` 순서 유지.
- `kindWeights(p)` — 해금 안 된 유형은 0:
  - normal `max(1, 6 - p)`, charger `1 + 0.6 * p`, sniper `0.5 + 0.6 * p`, defender `0.4 * p`, mine `0.4 * p`
- `pickKind`: `total = Σ weights`; `total <= 0` → `'normal'`. `threshold = random * total`; `ENEMY_KINDS` 순서로 누적합이 `threshold` 를 **초과**하는 첫 유형 반환(부동소수 오차 대비 마지막 양수 가중치 유형을 기본값으로).

### I04. GameScene 연결 (보스·신규 유형 없이)

- Related Files:
  - `app/src/scenes/GameScene.ts` :: `update`, `spawnEnemy` — 새 API 로 교체; modify

#### Details
- import 를 `import { DifficultyParams, getDifficulty } from '../logic/difficulty';` 그대로 두되 호출을 `getDifficulty(now, { bossAlive: false })` 로 변경(T07 에서 실제 보스 상태로 교체).
- `spawnEnemy` 의 `diff.enemyHp` → `diff.baseEnemyHp` 로 이름 변경. 그 외 동작은 그대로(아직 일반형만).
- `unlockedKinds`/`pickKind` 는 이 Task 에서 GameScene 이 사용하지 않는다(T04 에서 연결). export 함수는 `noUnusedLocals` 대상이 아니므로 빌드에 문제 없음.

### I05. 테스트

- Related Files:
  - `app/test/logic/difficulty.test.ts` :: 전체 재작성 — 기존 `getDifficulty`/`DIFFICULTY_LIMITS` 테스트 삭제; modify

#### Details
- `curvePressure`: 모든 `CURVE_POINTS` 점에서 정확히 그 값; 중간값 15s→0.7, 67.5s→1.3, 82.5s→1.5, 127.5s→2.2, 165s→3.4 (`toBeCloseTo(…, 6)`); -10→0.4, 999→3.8.
- `toCycleTime(0)`={0,0}, `(179_999)`={0,179_999}, `(180_000)`={1,0}, `(-5)`={0,0}.
- `getPressure`: 30s bossAlive false → 1.0; 100s bossAlive **true** → 1.0(유예), 100s false → 보간값(90→2.0, 120→2.6 사이 100s = 2.2); 110s true → `curvePressure(110)`(=2.4); 75s true → 1.0; 255s(=cycle1, 75s) true → 4.4(=1.0+3.4); 200s(cycle1, 20s) false → `curvePressure(20)+3.4` (=0.8+3.4=4.2); **연속성**: `getPressure(179_999,{bossAlive:false})` 와 `getPressure(180_000,{bossAlive:false})` 의 차이 < 0.01.
- `paramsFromPressure(0.4)` = `{pressure:0.4, spawnIntervalMs:1208, baseEnemyHp:1, enemySpeed:124, enemyBulletSpeed:188, enemyFireIntervalMs:2480}`; `paramsFromPressure(100)` = 모든 상한값; `paramsFromPressure(-1)` 은 `paramsFromPressure(0)` 과 같음.
- `unlockedKinds`: 0s→[normal]; 30s→[normal,charger]; 50s→+sniper; 80s bossAlive true→[normal,charger]; 95s bossAlive false→[normal,charger,sniper,defender]; 95s bossAlive true→[normal,charger]; 115s bossAlive true→[normal,charger,sniper,defender]; 125s false→5종; 190s(cycle1) false→5종; 260s(cycle1, 80s) true→[normal,charger].
- `kindWeights`: 미해금 유형 0; p=0 에서 defender·mine 0.
- `pickKind`: 가중치 {normal:1, charger:1, 나머지 0} 에서 random 0→normal, 0.49→normal, 0.5→charger, 0.999→charger; 전부 0 → 'normal'.

## Acceptance Criteria
- [ ] 기존 `DIFFICULTY_LIMITS`·구 `getDifficulty(elapsedMs)` 시그니처가 코드에서 사라짐(`grep -rn DIFFICULTY_LIMITS app/` 결과 없음)
- [ ] 게임이 이전처럼 플레이되고(일반형만), 30초 이후 75초까지 스폰이 잦아졌다가 75초 부근에서 약간 줄어듦
- [ ] 테스트·타입 검사·빌드 통과

## Validation
- `npm --prefix app test` — difficulty 테스트 포함 전체 PASS
- `npm --prefix app run typecheck` — 오류 없음
- `npm --prefix app run build` — 성공
- 수동/자동: `npm run dev` 후 콘솔에서 `__SKY_GAME__.scene.getScene('Game').run.elapsedMs = 74000` 설정 → 1초 뒤 스폰 간격이 줄어든 상태 확인(선택)

## Commit Message
```text
feat(difficulty): replace linear difficulty with 3-minute pressure curve

Plan: 2026-11-28-difficulty-enemies-boss
Phase: P01-combat-expansion
Task: T01-difficulty-curve

- interpolate the user's graph per 180s cycle and add +3.4 pressure per cycle so cycles join smoothly
- hold pressure at 1.0 while a boss is alive between 75s and 110s
- add enemy kind unlock schedule, weights and weighted pick
```

## Progress
- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending
