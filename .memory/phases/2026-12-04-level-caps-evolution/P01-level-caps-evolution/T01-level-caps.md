# Task: T01 보스 구간별 P 레벨 상한 (초과 P → 코인 1개)

## Status: done

## Goal
공격(P) 아이템으로 오를 수 있는 무기 레벨에 보스 진행 구간별 상한을 건다.

| 구간 | 상한 |
| :--- | :--- |
| 1차 보스 등장 전 | Lv8 |
| 1차 보스전 중 | Lv13 |
| 1차 처치 후 ~ 2차 등장 전 | Lv19 |
| 2차 보스전부터 | Lv24 |

상한에 걸린 P는 떨어지는 대신 **코인 1개**가 된다. 지금은 잘하면 3분에 만렙이라 성장이 너무 빠르다.

## Decision Summary
- **D01 판정 시점:** P를 떨어뜨리는 순간 `level + 화면에 떨어지는 중인 P 수 ≥ min(구간 상한, MAX_POWER_LEVEL)`이면 코인 1개로 바꾼다.
- **만렙 이후:** `level ≥ MAX_POWER_LEVEL`이면 P를 허용한다(연사 가속).
- **적용 대상:** 처치 드롭과 보너스 드롭 모두(`dropPowerup` 한 곳).
- **만렙 값:** 이 Task 시점에는 21이고 T02에서 24가 된다. 공식이 `min(상한, MAX)`이라 그대로 동작한다.
- **D05:** e2e `lib.start()`가 `s.powerCapOn = false`로 상한을 끈다. 상한 체크에서만 직접 켠다.

## Implementation

### I01. 순수 규칙
- Related Files:
  - `app/src/logic/levelCap.ts` :: `LEVEL_CAPS`, `powerLevelCap`, `allowPowerDrop`; new (Phaser import 금지)
  - `app/src/logic/runState.ts` :: `RunState.bossesDefeated`, `createRunState`; modify
#### Details
- `levelCap.ts`:
  ```ts
  // Pure rules: must not import phaser.

  /** Highest weapon level reachable through P items in each boss stage. */
  export const LEVEL_CAPS = { beforeBoss1: 8, boss1Fight: 13, beforeBoss2: 19, boss2Onward: 24 } as const;

  /** Stage cap from boss progress: the next cap opens as soon as a boss appears. */
  export function powerLevelCap(bossesDefeated: number, bossAlive: boolean): number {
    if (bossesDefeated <= 0) return bossAlive ? LEVEL_CAPS.boss1Fight : LEVEL_CAPS.beforeBoss1;
    if (bossesDefeated === 1) return bossAlive ? LEVEL_CAPS.boss2Onward : LEVEL_CAPS.beforeBoss2;
    return LEVEL_CAPS.boss2Onward;
  }

  /**
   * May a P item drop now? Falling P items already count toward the cap, so the cap can never be overshot;
   * missed ones stop counting once they leave the screen. At max level P is always allowed (rapid fire).
   */
  export function allowPowerDrop(level: number, fallingPower: number, cap: number, maxLevel: number): boolean {
    if (level >= maxLevel) return true;
    return level + fallingPower < Math.min(cap, maxLevel);
  }
  ```
- `runState.ts`:
  - `RunState`에 `/** bosses killed this run (drives the P level caps) */ bossesDefeated: number;`를 추가한다(`kills` 다음).
  - `createRunState()`에 `bossesDefeated: 0,`를 추가한다.

### I02. GameScene
- Related Files:
  - `app/src/scenes/GameScene.ts` :: 필드 `powerCapOn`, `create`, `dropPowerup`, `onPlayerGetPowerup`, `onBossDefeated`; modify
#### Details
- 필드: `/** P level caps on (e2e turns them off in lib.start for deterministic pickups) */ private powerCapOn!: boolean;`
- `create()`: `this.run = createRunState();` 근처(다른 필드 리셋 구간)에 `this.powerCapOn = true;`를 추가한다.
- `dropPowerup(x, y)`: 현재 시작부는 다음과 같다.
  ```ts
  const powerup = this.powerups.get() as Sprite | null;
  if (!powerup) return;
  const kind = pickPowerupKind(Math.random());
  ```
  다음으로 바꾼다. 종류를 먼저 정하고, P가 상한에 걸리면 풀 객체를 꺼내지 않고 코인을 떨어뜨린다.
  ```ts
  const kind = pickPowerupKind(Math.random());
  if (kind === 'power' && this.powerCapOn && !this.canDropPower()) {
    this.dropCoins(x, y, 1, false); // capped P becomes one coin
    return;
  }
  const powerup = this.powerups.get() as Sprite | null;
  if (!powerup) return;
  ```
  - **난수 순서:** `Math.random` 호출 횟수와 순서는 그대로다(종류 1회). `dropCoins`는 `Phaser.Math.Between`을 쓰므로 e2e의 `Math.random` 스텁 순서에 영향이 없다.
- 신규 메서드:
  ```ts
  private canDropPower(): boolean {
    const falling = (this.powerups.getChildren() as Sprite[]).filter((p) => p.active && p.getData('kind') === 'power').length;
    const cap = powerLevelCap(this.run.bossesDefeated, this.boss !== null);
    return allowPowerDrop(this.run.powerLevel, falling, cap, MAX_POWER_LEVEL);
  }
  ```
- `onPlayerGetPowerup`: `powerup.disableBody(true, true);` 다음, `applyPowerup` 호출 **앞**에 안전장치를 넣는다. 정상 흐름에서는 떨어지는 P를 이미 세므로 도달하지 않는다. 다만 e2e가 레벨을 직접 바꾸는 등 예외 상황에서 상한을 넘지 않게 막는다.
  ```ts
  const kind = powerup.getData('kind') as PowerupKind;
  if (kind === 'power' && this.powerCapOn && this.run.powerLevel < MAX_POWER_LEVEL
      && this.run.powerLevel >= powerLevelCap(this.run.bossesDefeated, this.boss !== null)) {
    this.run.coins += 1;
    return;
  }
  ```
  - 이어지는 `applyPowerup(..., powerup.getData('kind') as PowerupKind, ...)`는 `kind` 변수를 쓰도록 바꾼다.
- `onBossDefeated()`: `this.run.kills += BOSS.killCredit;` 다음 줄에 `this.run.bossesDefeated += 1;`를 추가한다.
- import:
  - `import { allowPowerDrop, powerLevelCap } from '../logic/levelCap';`
  - `MAX_POWER_LEVEL`(`../logic/weapon`에서 이미 import 중인 줄에 추가)

### I03. 테스트 · e2e
- Related Files:
  - `app/test/logic/levelCap.test.ts`; new
    - `powerLevelCap(0,false)=8`, `(0,true)=13`, `(1,false)=19`, `(1,true)=24`, `(2,false)=24`, `(5,true)=24`
    - `allowPowerDrop(7,0,8,21)=true`, `(7,1,8,21)=false`(떨어지는 P 포함), `(8,0,8,21)=false`
    - `allowPowerDrop(20,0,24,21)=true`, `(20,1,24,21)=false`(만렙이 상한보다 낮으면 만렙 기준)
    - `allowPowerDrop(21,5,8,21)=true`(만렙 이후 연사 가속은 항상 허용)
  - `app/e2e/lib.mjs` :: `start()`; modify — 기존 evaluate 안에 `s.powerCapOn = false;`를 추가한다. 주석: `// P level caps off by default: many checks set the weapon level directly`
  - `app/e2e/weapon-powerups.mjs`; modify — `// FPS at Lv21` 주석 줄 **앞**에 추가한다.
    ```js
    // P level caps: Lv8 before the first boss; falling P count toward the cap; the extra P becomes one coin
    const capped = await t.game((s) => {
      s.powerCapOn = true;
      s.powerups.getChildren().forEach((p) => p.active && p.disableBody(true, true));
      s.coins.getChildren().forEach((c) => c.active && c.disableBody(true, true));
      s.run.bossesDefeated = 0;
      s.run.powerLevel = 7;
      const orig = Math.random; Math.random = () => 0.1; // power
      s.dropPowerup(240, 100);
      s.dropPowerup(280, 100);
      Math.random = orig;
      const r = { boss: !!s.boss, power: s.powerups.getChildren().filter((p) => p.active && p.getData('kind') === 'power').length, coins: s.coins.countActive(true) };
      s.run.bossesDefeated = 1; // stage cap 19: Lv7 + 1 falling is fine
      Math.random = () => 0.1; s.dropPowerup(320, 100); Math.random = orig;
      r.after = s.powerups.getChildren().filter((p) => p.active && p.getData('kind') === 'power').length;
      s.powerups.getChildren().forEach((p) => p.active && p.disableBody(true, true));
      s.run.bossesDefeated = 0;
      s.powerCapOn = false;
      return r;
    });
    t.check('P level cap: second P before boss 1 becomes a coin', !capped.boss && capped.power === 1 && capped.coins === 1 && capped.after === 2, capped);
    ```

## Acceptance Criteria
- [ ] 1차 보스 전에는 Lv8을 넘지 못하고, 넘치는 P는 코인 1개로 떨어진다.
- [ ] 보스가 나오면 다음 상한(13 / 24)이 열리고, 처치하면 19 / 24가 된다.
- [ ] 만렙에서는 P가 그대로 연사 가속으로 나온다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) `node app/e2e/run-all.mjs weapon-powerups coins combat` — PASS. combat의 무작위 흔들림 2건은 재실행으로 확인한다.

## Commit Message
```text
feat(powerups): cap the weapon level per boss stage and turn extra P into coins

Plan: 2026-12-04-level-caps-evolution
Phase: P01-level-caps-evolution
Task: T01-level-caps

- caps Lv8 before boss 1, 13 during it, 19 until boss 2, 24 from boss 2; falling P count toward the cap
- capped P drops one coin; at max level P still gives rapid fire
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: b8754fe
