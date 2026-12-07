# Task: T03 기본형 체력 보스 단계별 1 / 2 / 3 / 4 · 돌진형 체력 최대 2

## Status: done

## Goal
기본형(normal)의 체력을 시간이 아니라 보스 단계로 정한다. 사용자는 "파워업을 했는데도 2~3발을 버틴다"고 했다.
- 원인: 지금은 `hp = 1 + ⌊난이도⌋`라 30초부터 2, 90초부터 3, 1차 보스 뒤에는 4~5로 오른다. 반면 Lv1~5 탄 피해는 1, Lv6~8은 1.2~1.6이다.

| 구간 | 체력 |
| :--- | :--- |
| 1차 보스 등장 전 | 1 |
| 1차 보스 등장 ~ 2차 보스 등장 전 | 2 |
| 2차 보스 등장 ~ 3차 보스 20초 전 | 3 |
| 3차 보스 20초 전(2차 처치 + 20초)부터 | 4 (이후 고정) |

돌진형 체력은 지금 공식을 쓰되 **최대 2**로 제한한다(사용자 요청). 지금은 난이도 4.2 이상에서 3이 되어 기본형보다 단단해진다.

## Decision Summary
- **D05([결정 문서](../../../decisions/2026-12-07-early-ease.md)):** 위 표를 따른다.
  - 다음 보스는 처치 `NEXT_BOSS_DELAY_MS`(40초) 뒤에 나온다. 그래서 "3차 보스 20초 전"은 2차 처치 후 20초다.
  - 체력은 생성 시점에 정한다. 이미 화면에 있는 적은 바뀌지 않는다.
- **D06:** 돌진형은 `enemyHp`에 상한 2를 둔다(`ENEMY_STATS.charger.maxHp`).
- 요새 드론·방어형(방어막 규칙)은 그대로다. `baseEnemyHp`·`paramsFromPressure`는 바꾸지 않는다.

## Implementation

### I01. 순수 규칙
- Related Files:
  - `app/src/logic/enemyStats.ts` :: `NORMAL_HP`(new), `normalEnemyHp`(new); modify
#### Details
- import를 바꾼다: `import type { EnemyKind } from './difficulty';` → `import { type EnemyKind, NEXT_BOSS_DELAY_MS } from './difficulty';`
  - `difficulty.ts`는 `enemyStats.ts`를 import하지 않으므로 순환 참조가 없다.
- `enemyHp` 함수 아래에 추가한다.
  ```ts
  /** Normal-type HP by boss stage (user schedule), not by pressure. */
  export const NORMAL_HP = {
    beforeFirstBoss: 1,
    untilSecondBoss: 2,
    fromSecondBoss: 3,
    /** from this long before the 3rd boss (= 20s after the 2nd boss kill) on, and for the rest of the run */
    late: 4,
    lateLeadMs: 20_000,
  } as const;

  /**
   * 1 before the 1st boss appears → 2 from the 1st boss until the 2nd appears → 3 from the 2nd boss
   * → 4 from 20s before the 3rd boss (the next boss comes NEXT_BOSS_DELAY_MS after a kill) onward.
   */
  export function normalEnemyHp(bossesDefeated: number, bossAlive: boolean, sinceBossKillMs: number): number {
    if (bossesDefeated <= 0) return bossAlive ? NORMAL_HP.untilSecondBoss : NORMAL_HP.beforeFirstBoss;
    if (bossesDefeated === 1) return bossAlive ? NORMAL_HP.fromSecondBoss : NORMAL_HP.untilSecondBoss;
    if (bossesDefeated === 2 && !bossAlive && sinceBossKillMs < NEXT_BOSS_DELAY_MS - NORMAL_HP.lateLeadMs) return NORMAL_HP.fromSecondBoss;
    return NORMAL_HP.late;
  }
  ```
  - `sinceBossKillMs`가 `NaN`이면 비교가 false라 4가 된다. 호출부는 항상 숫자(처치 전에는 `Infinity`)를 넘긴다.

### I01b. 돌진형 체력 상한
- Related Files:
  - `app/src/logic/enemyStats.ts` :: `ENEMY_STATS`, `enemyHp`; modify
#### Details
- 현재:
  ```ts
  export const ENEMY_STATS: Record<ShipKind, { hpMul: number; speedMul: number }> = {
    normal: { hpMul: 1, speedMul: 1 },
    charger: { hpMul: 0.6, speedMul: 1.3 },
    ...
  export function enemyHp(kind: ShipKind, baseHp: number): number {
    return Math.max(1, Math.round(baseHp * ENEMY_STATS[kind].hpMul));
  }
  ```
- 변경:
  ```ts
  /** maxHp: optional HP ceiling (charger: never tougher than 2 hits of 1 damage) */
  export const ENEMY_STATS: Record<ShipKind, { hpMul: number; speedMul: number; maxHp?: number }> = {
    normal: { hpMul: 1, speedMul: 1 },
    charger: { hpMul: 0.6, speedMul: 1.3, maxHp: 2 },
    sniper: { hpMul: 1.5, speedMul: 0 },
    defender: { hpMul: 3, speedMul: 0.45 },
    drone: { hpMul: 2, speedMul: 0 },
  };

  export function enemyHp(kind: ShipKind, baseHp: number): number {
    const s = ENEMY_STATS[kind];
    return Math.min(s.maxHp ?? Infinity, Math.max(1, Math.round(baseHp * s.hpMul)));
  }
  ```
- 돌진형 체력: 난이도 0~2.x → 1, 3.x → 2, 4 이상 → 2(이전 3).
- `ENEMY_STATS.charger.speedMul`을 읽는 곳(`enemies.ts`)은 타입만 넓어져서 그대로 동작한다.

### I02. World · 생성
- Related Files:
  - `app/src/entities/world.ts` :: `World`; modify
  - `app/src/scenes/GameScene.ts` :: `create()`의 `this.world = { ... }`; modify
  - `app/src/entities/enemies.ts` :: `spawnShip`의 상태 리터럴 `hp:`; modify
#### Details
- `World`에 추가한다(T02의 `bossAlive(): boolean;` 아래).
  ```ts
  /** ms since the last boss kill (Infinity before the first kill) */
  sinceBossKillMs(): number;
  ```
- GameScene world 리터럴(`bossAlive: () => this.boss !== null,` 아래):
  ```ts
  sinceBossKillMs: () => this.run.elapsedMs - this.run.lastBossKillAtMs,
  ```
  - `run.lastBossKillAtMs`의 초기값은 `-Infinity`(`logic/runState.ts`)라 처치 전에는 `Infinity`가 된다. 이미 `update()`의 `ctx.sinceBossKillMs`가 같은 식이다.
- `enemies.ts` `spawnShip`:
  - 현재: `hp: enemyHp(kind, d.baseEnemyHp),`
  - 변경:
    ```ts
    // normal: by boss stage (1/2/3/4); other kinds still scale with pressure
    hp: kind === 'normal' ? normalEnemyHp(world.bossesDefeated(), world.bossAlive(), world.sinceBossKillMs()) : enemyHp(kind, d.baseEnemyHp),
    ```
  - import에 `normalEnemyHp`를 추가한다(`../logic/enemyStats`).

### I03. 테스트 · e2e · 문서
- Related Files:
  - `app/test/logic/enemyStats.test.ts` :: `describe('normalEnemyHp')`(new); modify — import에 `normalEnemyHp, NORMAL_HP` 추가
    - `(0, false, Infinity)` → 1
    - `(0, true, Infinity)` → 2(1차 보스전)
    - `(1, false, 5_000)` → 2, `(1, false, 39_000)` → 2
    - `(1, true, 50_000)` → 3(2차 보스전)
    - `(2, false, 0)` → 3, `(2, false, 19_999)` → 3, `(2, false, 20_000)` → 4
    - `(2, true, 60_000)` → 4(3차 보스전), `(3, false, 1_000)` → 4, `(6, true, 0)` → 4
    - `NORMAL_HP.lateLeadMs === 20_000`
  - `describe('enemyHp')`: `expect(enemyHp('charger', 5)).toBe(3);` → `toBe(2)`. 다음 줄을 추가한다: `expect(enemyHp('charger', 10)).toBe(2);`, `expect(enemyHp('charger', 3)).toBe(2);`, `expect(enemyHp('drone', 5)).toBe(10);`(상한 없음 확인). 테스트 이름 `'scales base HP per kind with a minimum of 1'` → `'scales base HP per kind with a minimum of 1 (charger capped at 2)'`
  - 기존 `enemyHp('normal', 3)` 테스트는 그대로 둔다(함수 자체는 남아 있다).
  - `app/e2e/enemies.mjs`; modify — fps 체크 앞에 추가한다(보스가 없는 상태에서 처치 수·처치 시각만 바꿔 생성 체력을 본다).
    ```js
    // normal HP by boss stage (no boss on screen here): 1 → 2 → 3 → 4
    const hps = await t.page.evaluate(async () => {
      const s = window.__SKY_GAME__.scene.getScene('Game');
      const mod = await import('/src/entities/enemies.ts');
      const saved = { d: s.run.bossesDefeated, k: s.run.lastBossKillAtMs };
      const hpAt = (defeated, sinceKillMs) => {
        s.run.bossesDefeated = defeated;
        s.run.lastBossKillAtMs = s.run.elapsedMs - sinceKillMs;
        const e = mod.spawnShip(s.world, 'normal', { x: 100, y: -30 });
        const hp = e.getData('state').hp;
        e.disableBody(true, true);
        return hp;
      };
      const out = [hpAt(0, Infinity), hpAt(1, 5000), hpAt(2, 5000), hpAt(2, 25000)];
      s.run.bossesDefeated = saved.d; s.run.lastBossKillAtMs = saved.k;
      return out;
    });
    t.check('normal HP by boss stage 1/2/3/4', hps.join() === '1,2,3,4', hps);
    // charger HP never above 2, even at high pressure (diff is replaced every frame, so set and read in one call)
    const chHp = await t.page.evaluate(async () => {
      const s = window.__SKY_GAME__.scene.getScene('Game');
      const mod = await import('/src/entities/enemies.ts');
      const saved = s.diff;
      s.diff = { ...saved, baseEnemyHp: 10 };
      const e = mod.spawnShip(s.world, 'charger', { x: 100, y: -30 });
      s.diff = saved;
      const hp = e.getData('state').hp;
      e.disableBody(true, true);
      return hp;
    });
    t.check('charger HP capped at 2', chHp === 2, chHp);
    ```
    - `world.difficulty()`는 `() => this.diff`라 같은 호출 안에서 바꾸면 생성에 반영된다.
    - `hpAt(0, Infinity)`: `elapsedMs - Infinity = -Infinity`가 `lastBossKillAtMs`가 되어 처음 상태와 같다.
    - `s.boss`는 이 시점에 `null`이다(40초대, 보스 75초 전). 보스전 구간(2·3)은 단위 테스트가 맡는다.
  - `README.md` :: `## 게임 규칙`의 `- 일반형: 직선 하강 + 플레이어 조준 사격` → `- 일반형: 직선 하강 + 플레이어 조준 사격. 체력은 보스 단계별로 1(1차 보스 전) → 2(1차 보스부터) → 3(2차 보스부터) → 4(3차 보스 20초 전부터)`
    - `- 돌진형(30초~): 좌·우 상단에서 약하게 따라오며 돌진, 부딪히면 체력 −1` 끝에 `, 체력 최대 2`를 붙인다. (T02가 이 줄을 이미 바꿨다면 그 문장 끝에 붙인다.)

## Acceptance Criteria
- [ ] 1차 보스 등장 전 기본형은 탄 1발에 죽는다.
- [ ] 기본형 체력이 1차 보스 등장 2, 2차 보스 등장 3, 2차 처치 20초 후 4로 오르고 그 뒤로는 4다.
- [ ] 돌진형 체력은 어떤 난이도에서도 2를 넘지 않는다.
- [ ] 요새 드론·방어형 규칙은 그대로다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180, 수정 후 몇 초 대기) `node app/e2e/run-all.mjs > <scratchpad>/e2e-all.log 2>&1`(백그라운드) — `all suites passed`, FPS ≥ 55
  - 무작위 흔들림 체크(combat "2 unlock schedule"·"7 ultimate", mines "all ship kinds appear", weapon-powerups "Lv1 shot count", enemies "40s has charger"·"100s has defender")가 실패하면 해당 스위트를 다시 돌려 확인한다.

## Commit Message
```text
feat(enemies): normal HP steps with the boss stage, chargers capped at 2

Plan: 2026-12-07-early-ease
Phase: P01-early-ease
Task: T03-normal-hp-stages

- normalEnemyHp: 1 before boss 1, 2 until boss 2 appears, 3 from boss 2, 4 from 20s before boss 3
- chargers never exceed 2 HP; World.sinceBossKillMs()
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
