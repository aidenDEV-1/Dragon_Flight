# Task: T02 순수 게임 규칙 로직 (난이도·무기·체력·시간 포맷)

## Status: pending

## Goal
게임 밸런스를 결정하는 규칙(시간 비례 난이도, 파워업 무기 단계, HP/무적, 시간 표시 포맷)을 **Phaser 를 import 하지 않는 순수 함수**로 `app/src/logic/` 에 구현하고 Vitest 로 고정한다. 씬 코드(T03/T04)는 이 함수들의 반환값만 사용한다.

## Decision Summary
- D10: 직선탄 자동 발사 + 파워업 단계 상승(최대 5단계). D11: HP 3, 피격 시 −1 + 1.5초 무적, 시간 비례 난이도(상한 있음), 무한 모드.
- D17: 규칙은 순수 함수로 분리해 단위 테스트.
- **Phaser import 금지**: Vitest(node 환경)에서 Phaser 를 import 하면 `window`/canvas 미존재로 실패한다.

## Implementation

### I01. 난이도 곡선

- Related Files:
  - `app/src/logic/difficulty.ts` :: `DifficultyParams`, `getDifficulty`, `DIFFICULTY_LIMITS` — 경과 시간 → 난이도; new

#### Details
- **Signatures & Types**:
  ```ts
  export interface DifficultyParams {
    spawnIntervalMs: number;      // 적 1기 스폰 간격
    enemyHp: number;              // 적 체력(플레이어 탄 1발 = 1 데미지)
    enemySpeed: number;           // 적 하강 속도 px/s
    enemyBulletSpeed: number;     // 적 탄속 px/s
    enemyFireIntervalMs: number;  // 적 1기당 발사 간격
  }

  export const DIFFICULTY_LIMITS = {
    minSpawnIntervalMs: 250,
    maxEnemyHp: 10,
    maxEnemySpeed: 320,
    maxEnemyBulletSpeed: 420,
    minEnemyFireIntervalMs: 900,
  } as const;

  export function getDifficulty(elapsedMs: number): DifficultyParams;
  ```
- **공식** (`t = Math.max(0, elapsedMs) / 1000` 초):
  - `spawnIntervalMs = Math.max(250, Math.round(1200 - 15 * t))` (≈63초에 하한)
  - `enemyHp = Math.min(10, 1 + Math.floor(t / 20))`
  - `enemySpeed = Math.min(320, 120 + 2 * t)`
  - `enemyBulletSpeed = Math.min(420, 180 + 3 * t)`
  - `enemyFireIntervalMs = Math.max(900, Math.round(2500 - 20 * t))`
- **테스트**: t=0 → `{1200, 1, 120, 180, 2500}`; t=10s → `{1050, 1, 140, 210, 2300}`; t=40s → hp 3; t=1000s → 모든 값이 LIMITS 와 같음; 음수 elapsed → t=0 과 동일; 경과 시간이 늘면 각 값이 단조(spawn/fire 간격 비증가, hp/speed 비감소) — 0~300s 를 1s 간격으로 검사.

### I02. 무기(파워업) 단계

- Related Files:
  - `app/src/logic/weapon.ts` :: `ShotSpec`, `WeaponSpec`, `MAX_POWER_LEVEL`, `PLAYER_BULLET_SPEED`, `POWERUP_DROP_CHANCE`, `getWeaponSpec`, `nextPowerLevel`, `shouldDropPowerup`; new

#### Details
- **Signatures & Types**:
  ```ts
  export interface ShotSpec { offsetX: number; angleDeg: number } // angleDeg: 0 = 정면(위), 음수 = 왼쪽
  export interface WeaponSpec { intervalMs: number; shots: readonly ShotSpec[] }

  export const MIN_POWER_LEVEL = 1;
  export const MAX_POWER_LEVEL = 5;
  export const PLAYER_BULLET_SPEED = 600;  // px/s
  export const POWERUP_DROP_CHANCE = 0.12;

  export function getWeaponSpec(level: number): WeaponSpec;
  export function nextPowerLevel(level: number): number;
  export function shouldDropPowerup(random: number): boolean; // random ∈ [0,1)
  ```
- **단계 표** (`WEAPON_TABLE: Record<1|2|3|4|5, WeaponSpec>`):
  | Lv | intervalMs | shots |
  | :-- | :-- | :-- |
  | 1 | 250 | `[{0,0}]` |
  | 2 | 250 | `[{-8,0},{8,0}]` |
  | 3 | 220 | `[{0,-10},{0,0},{0,10}]` |
  | 4 | 160 | `[{0,-12},{0,0},{0,12}]` |
  | 5 | 140 | `[{0,-20},{0,-10},{0,0},{0,10},{0,20}]` |
- **Logic**: `getWeaponSpec` 는 level 을 `Math.trunc` 후 `[1,5]` 로 clamp 해 표 조회(NaN → 1). `nextPowerLevel = Math.min(MAX, clamp(level)+1)`. `shouldDropPowerup = random < POWERUP_DROP_CHANCE`. 피격 시 단계 하락 **없음**(결정 범위 밖 — 추가하지 말 것).
- **테스트**: Lv1~5 shots 개수 1,2,3,3,5; 0/−3/NaN → Lv1 스펙; 9 → Lv5 스펙; `nextPowerLevel(5) === 5`, `(1) === 2`; `shouldDropPowerup(0.119) === true`, `(0.12) === false`; 단계가 오를수록 `intervalMs` 비증가.

### I03. 플레이어 체력 / 무적

- Related Files:
  - `app/src/logic/playerHealth.ts` :: `PLAYER_MAX_HP`, `INVINCIBLE_MS`, `HealthState`, `createHealth`, `isInvincible`, `applyHit`; new

#### Details
- **Signatures & Types**:
  ```ts
  export const PLAYER_MAX_HP = 3;
  export const INVINCIBLE_MS = 1500;

  export interface HealthState { hp: number; invincibleUntilMs: number }
  export interface HitResult { state: HealthState; damaged: boolean; dead: boolean }

  export function createHealth(): HealthState;                     // { hp: 3, invincibleUntilMs: 0 }
  export function isInvincible(state: HealthState, nowMs: number): boolean; // nowMs < invincibleUntilMs
  export function applyHit(state: HealthState, nowMs: number): HitResult;
  ```
- **Logic** (`nowMs` 는 씬의 **게임 경과 시간**(일시정지 시 멈춤) 기준 — 실시간 시계 금지):
  1. `state.hp <= 0` → `{ state, damaged: false, dead: true }` (이미 사망, 중복 처리 방지)
  2. `isInvincible` → `{ state, damaged: false, dead: false }`
  3. 그 외 → `hp = state.hp - 1`, `invincibleUntilMs = nowMs + INVINCIBLE_MS`, `dead = hp <= 0`. 새 객체 반환(입력 변형 금지).
- **테스트**: 3번 연속 다른 시각(0, 2000, 4000) 피격 → hp 0, dead true; 무적 중(0, 1000) 두 번째 피격 무시; 정확히 1500ms 에는 무적 해제(`isInvincible(…, 1500) === false`); 사망 후 추가 피격 → damaged false; 입력 객체 불변.

### I04. 시간 표시 포맷

- Related Files:
  - `app/src/logic/format.ts` :: `formatClock` — mm:ss(.d) 표시; new
  - `app/test/logic/*.test.ts` :: `difficulty.test.ts`, `weapon.test.ts`, `playerHealth.test.ts`, `format.test.ts`; new

#### Details
- ```ts
  export function formatClock(ms: number, withTenths = false): string;
  ```
  - `ms` 음수/NaN → 0 으로 처리. `totalSec = Math.floor(ms/1000)`, `mm = Math.floor(totalSec/60)`(60 이상이어도 그대로, 예 `"125:03"`), `ss` 2자리 0패딩. `withTenths` 면 `"." + Math.floor((ms % 1000) / 100)` 추가.
  - **내림만 사용(반올림 금지)**: 점수 공식이 `floor(ms/1000)` 이므로 화면의 초와 점수 계산 초가 일치해야 함.
- **테스트**: `0 → "00:00"`, `59_999 → "00:59"`, `60_000 → "01:00"`, `83_456, true → "01:23.4"`, `7_503_000 → "125:03"`, `-5 → "00:00"`.

## Acceptance Criteria
- [ ] `app/src/logic/*.ts` 어느 파일도 `phaser` 를 import 하지 않음
- [ ] 4개 테스트 파일 전부 통과
- [ ] `npm --prefix app run typecheck` 통과(미사용 변수 없음)

## Validation
- `npm --prefix app test` — logic 테스트 전부 PASS
- `npm --prefix app run typecheck` — 오류 없음
- `grep -rn "phaser" app/src/logic` — 출력 없음

## Commit Message
```text
feat(app): add pure game rules for difficulty, weapon levels and health

Plan: 2026-11-24-vertical-shooter-ranking
Phase: P02-game-client
Task: T02-game-rules-logic

- add time-based difficulty curve with caps
- add 5-level weapon table, powerup drop chance and level progression
- add HP/invincibility rules and floor-based clock formatting with tests
```

## Progress
- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending
