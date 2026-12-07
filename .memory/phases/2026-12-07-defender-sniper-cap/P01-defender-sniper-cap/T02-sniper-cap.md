# Task: T02 2차 보스 전 레이저 저격형 화면 최대 3마리

## Status: done

## Goal
게임 시작부터 2차 보스가 나오기 전까지 화면의 레이저 저격형을 **최대 3마리**로 제한한다. 3마리가 있으면 새 스폰에서 저격형을 후보에서 빼서 다른 적이 나온다. 저격형 1마리는 한 번에 레이저 1줄만 쏘므로 레이저도 동시에 최대 3줄이 된다(사용자 요청).

## Decision Summary
- **D02(2026-12-07):** 제한 기간은 `bossesDefeated === 0`, 또는 `bossesDefeated === 1`이고 보스가 없을 때다. 2차 보스가 나온 순간부터는 제한이 없다(처치 후 `bossesDefeated ≥ 2`도 제한 없음).
- **D03:** 활성 스프라이트 중 `kind === 'sniper'`를 센다(위·옆·아래에서 들어오는 중인 것과 퇴장 중인 것 포함).
- **난수 순서 유지:** 후보 목록에서 빼기만 한다. `pickKind`의 `Math.random()` 호출 수는 같아서 e2e 스텁 순서가 유지된다.
- 저격형은 일반 스폰(`spawnByKind`)에서만 나온다. 보스 소환(포격함: 일반·돌진형, 요새: 방어형·드론)에는 저격형이 없다.

## Implementation

### I01. 순수 규칙
- Related Files:
  - `app/src/logic/sniper.ts` :: `SNIPER.earlyMaxOnScreen`, `sniperCapApplies`(신규); modify
#### Details
- `SNIPER`에 추가한다: `/** laser snipers allowed on screen at once until the 2nd boss appears */ earlyMaxOnScreen: 3,`
- ```ts
  /** Until the 2nd boss appears (no kill yet, or one kill and no boss on screen) laser snipers are capped. */
  export function sniperCapApplies(bossesDefeated: number, bossAlive: boolean): boolean {
    return bossesDefeated <= 0 || (bossesDefeated === 1 && !bossAlive);
  }
  ```

### I02. 스폰 후보에서 제외
- Related Files:
  - `app/src/scenes/GameScene.ts` :: `spawnByKind`; modify
#### Details
- 현재 코드:
  ```ts
  private spawnByKind(ct: CycleTime, ctx: { bossAlive: boolean }): void {
    const available = unlockedKinds(ct, ctx);
    const kind: EnemyKind = available.length ? pickKind(kindWeights(this.diff.pressure, available), Math.random()) : 'normal';
  ```
- 변경:
  ```ts
  private spawnByKind(ct: CycleTime, ctx: { bossAlive: boolean }): void {
    let available = unlockedKinds(ct, ctx);
    // until the 2nd boss: at most 3 laser snipers on screen (one laser each)
    if (sniperCapApplies(this.run.bossesDefeated, ctx.bossAlive) && this.countActiveKind('sniper') >= SNIPER.earlyMaxOnScreen) {
      available = available.filter((k) => k !== 'sniper');
    }
    const kind: EnemyKind = available.length ? pickKind(kindWeights(this.diff.pressure, available), Math.random()) : 'normal';
  ```
- 신규 메서드(`spawnByKind` 바로 위):
  ```ts
  private countActiveKind(kind: ShipKind): number {
    let n = 0;
    for (const e of this.enemies.getChildren() as Sprite[]) if (e.active && getEnemyState(e).kind === kind) n += 1;
    return n;
  }
  ```
  - import: `SNIPER`, `sniperCapApplies`(`../logic/sniper`), `type ShipKind`(`../logic/enemyStats`). 이미 import된 것은 중복하지 않는다.
- `available`에 `'normal'`은 항상 남으므로 빈 배열이 되지 않는다.

### I03. 테스트 · e2e · 문서
- Related Files:
  - `app/test/logic/sniper.test.ts`; modify — `describe('sniperCapApplies')`:
    - `(0, false)`, `(0, true)`, `(1, false)` → `true`
    - `(1, true)`(2차 보스전), `(2, false)`, `(2, true)`, `(5, false)` → `false`
    - `SNIPER.earlyMaxOnScreen === 3`
  - `app/e2e/sniper.mjs`; modify — `await t.finish()` 앞에 추가한다.
    ```js
    // until the 2nd boss: at most 3 laser snipers on screen; after it the cap is gone
    const capRun = (defeated) => t.page.evaluate(async (defeated) => {
      const s = window.__SKY_GAME__.scene.getScene('Game');
      s.enemies.getChildren().forEach((e) => e.active && e.disableBody(true, true));
      s.run.bossesDefeated = defeated;
      const mod = await import('/src/entities/enemies.ts');
      for (let i = 0; i < 3; i++) mod.spawnShip(s.world, 'sniper');
      const ct = { cycle: 1, inCycleMs: 60000 }; // every kind unlocked
      for (let i = 0; i < 60; i++) s.spawnByKind(ct, { bossAlive: false });
      const n = s.enemies.getChildren().filter((e) => e.active && e.getData('state').kind === 'sniper').length;
      s.enemies.getChildren().forEach((e) => e.active && e.disableBody(true, true));
      s.run.bossesDefeated = 0;
      return n;
    }, defeated);
    await setup();
    const capped0 = await capRun(0);
    const capped1 = await capRun(1);
    const free2 = await capRun(2);
    t.check('laser snipers capped at 3 until the 2nd boss, free after', capped0 === 3 && capped1 === 3 && free2 > 3, { capped0, capped1, free2 });
    ```
    - `setup()`은 이 파일의 기존 헬퍼다(스폰 정지, 무적 등).
    - `spawnByKind`는 `private`지만 e2e는 런타임 객체를 직접 부르므로 문제없다.
    - `free2 > 3`은 확률 체크다. 60번 스폰 중 저격형이 1번 이상 나올 확률은 사실상 1이다(압박 4.7에서 저격형 가중치 약 3.3/전체 약 12).
  - `README.md` 51행(저격형 줄); modify — `3회 후 퇴장.` 뒤에 `2차 보스가 나오기 전까지는 화면에 최대 3마리.`를 추가한다.

## Acceptance Criteria
- [ ] 2차 보스 등장 전에는 레이저 저격형이 화면에 3마리를 넘지 않는다(레이저도 최대 3줄).
- [ ] 2차 보스가 나온 뒤에는 제한이 없다.
- [ ] 기존 저격형 e2e(사방 등장, 레이저 피격, 퇴장 등)가 그대로 PASS한다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180, 수정 후 몇 초 대기) `node app/e2e/run-all.mjs sniper enemies combat` — PASS

## Commit Message
```text
feat(sniper): at most 3 laser snipers on screen until the 2nd boss appears

Plan: 2026-12-07-defender-sniper-cap
Phase: P01-defender-sniper-cap
Task: T02-sniper-cap

- spawns drop the sniper from the candidates while 3 are active (bossesDefeated 0, or 1 with no boss)
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
